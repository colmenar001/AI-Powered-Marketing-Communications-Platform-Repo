package edu.gannon.cis.studio.auth;

import dev.samstevens.totp.code.CodeVerifier;
import dev.samstevens.totp.code.DefaultCodeGenerator;
import dev.samstevens.totp.code.DefaultCodeVerifier;
import dev.samstevens.totp.time.SystemTimeProvider;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.AuditLog;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/** Two-step sign-in: Gannon email + password (Argon2id), then a 6-digit authenticator code (TOTP). */
@RestController
@RequestMapping("/api/auth")
public class AuthController {
    public record LoginBody(String email, String password) {}
    public record CodeBody(String code, String email, String pendingToken) {}

    private final JdbcTemplate db;
    private final PasswordEncoder encoder;
    private final SessionStore sessions;
    private final AuditLog audit;
    private final LoginThrottle throttle;
    private final CodeVerifier verifier = new DefaultCodeVerifier(new DefaultCodeGenerator(), new SystemTimeProvider());

    public AuthController(JdbcTemplate db, PasswordEncoder encoder, SessionStore sessions, AuditLog audit, LoginThrottle throttle) {
        this.db = db; this.encoder = encoder; this.sessions = sessions; this.audit = audit; this.throttle = throttle;
    }

    @PostMapping("/login")
    public Map<String, Object> login(@RequestBody LoginBody body) {
        String email = body.email() == null ? "" : body.email().trim().toLowerCase();
        if (!email.endsWith("@gannon.edu")) throw new ApiException(401, "Use your Gannon email address.");
        lockCheck(email);
        var rows = db.queryForList("SELECT id, password_hash FROM app_user WHERE email = ?", email);
        if (rows.isEmpty() || !encoder.matches(body.password() == null ? "" : body.password(), (String) rows.get(0).get("password_hash"))) {
            audit.log(email, "SIGN_IN_FAILED", "wrong email or password");
            throttle.failed(email);
            throw new ApiException(401, "That email and password don't match.");
        }
        long id = ((Number) rows.get(0).get("id")).longValue();
        return Map.of("twoFactorRequired", true, "pendingToken", sessions.startPending(id));
    }

    @PostMapping("/verify-2fa")
    public Map<String, Object> verify(@RequestBody CodeBody body) {
        Long userId = sessions.takePending(body.pendingToken());
        if (userId == null) throw new ApiException(401, "Your sign-in expired. Enter your password again.");
        var u = db.queryForMap("SELECT id, email, name, role, totp_secret FROM app_user WHERE id = ?", userId);
        lockCheck((String) u.get("email"));
        if (body.code() == null || !verifier.isValidCode((String) u.get("totp_secret"), body.code().trim())) {
            audit.log((String) u.get("email"), "SIGN_IN_FAILED", "wrong 2FA code");
            throttle.failed((String) u.get("email"));
            throw new ApiException(401, "That code didn't work. Enter the current 6-digit code from your authenticator app.");
        }
        Session s = new Session(userId, (String) u.get("email"), (String) u.get("name"), (String) u.get("role"));
        throttle.succeeded(s.email());
        audit.log(s.email(), "SIGN_IN", "password + 2FA");
        return Map.of("token", sessions.startSession(s),
                "user", Map.of("email", s.email(), "name", s.name(), "role", s.role()));
    }

    @PostMapping("/logout")
    public Map<String, Object> logout(@org.springframework.web.bind.annotation.RequestHeader(value = "Authorization", required = false) String header) {
        if (header != null && header.startsWith("Bearer ")) sessions.end(header.substring(7));
        return Map.of("ok", true);
    }

    private void lockCheck(String email) {
        long s = throttle.secondsLocked(email);
        if (s > 0) {
            audit.log(email, "SIGN_IN_LOCKED", "too many failed attempts");
            throw new ApiException(429, "Too many failed sign-in attempts. Try again in " + ((s + 59) / 60) + " minute(s).");
        }
    }
}
