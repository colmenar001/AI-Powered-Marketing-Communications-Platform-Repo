package edu.gannon.cis.studio.auth;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.util.Base64;
import java.util.HexFormat;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Keeps sign-in state in PostgreSQL (table AUTH_SESSION), so a restart no longer signs everyone out.
 * Step 1 (password OK) gives a short-lived pending token; step 2 (2FA OK) gives the session token.
 * Only the SHA-256 hash of a token is stored.
 */
@Component
public class SessionStore {
    private final JdbcTemplate db;
    private final SecureRandom random = new SecureRandom();

    public SessionStore(JdbcTemplate db) { this.db = db; }

    private String newToken() {
        byte[] b = new byte[32];
        random.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    static String hash(String token) {
        try {
            return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(token.getBytes(StandardCharsets.UTF_8)));
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }

    private String store(long userId, String kind, int seconds) {
        String t = newToken();
        db.update("INSERT INTO auth_session (token_hash, user_id, kind, expires_at) VALUES (?, ?, ?, now() + make_interval(secs => ?))",
            hash(t), userId, kind, seconds);
        return t;
    }

    public String startPending(long userId) { return store(userId, "PENDING", 300); }

    /** Returns the user id once; the pending token cannot be used a second time. */
    public Long takePending(String token) {
        if (token == null) return null;
        var rows = db.queryForList(
            "DELETE FROM auth_session WHERE token_hash = ? AND kind = 'PENDING' RETURNING user_id, expires_at > now() AS valid", hash(token));
        if (rows.isEmpty() || !Boolean.TRUE.equals(rows.get(0).get("valid"))) return null;
        return ((Number) rows.get(0).get("user_id")).longValue();
    }

    public String startSession(Session s) { return store(s.userId(), "ACTIVE", 8 * 3600); }

    public Session find(String token) {
        if (token == null) return null;
        var rows = db.queryForList(
            "SELECT u.id, u.email, u.name, u.role FROM auth_session s JOIN app_user u ON u.id = s.user_id " +
            "WHERE s.token_hash = ? AND s.kind = 'ACTIVE' AND s.expires_at > now()", hash(token));
        if (rows.isEmpty()) return null;
        var r = rows.get(0);
        return new Session(((Number) r.get("id")).longValue(), (String) r.get("email"), (String) r.get("name"), (String) r.get("role"));
    }

    /** Sign-out support and housekeeping. */
    public void end(String token) {
        if (token != null) db.update("DELETE FROM auth_session WHERE token_hash = ?", hash(token));
    }

    @Scheduled(fixedDelay = 600_000)
    public void purgeExpired() { db.update("DELETE FROM auth_session WHERE expires_at < now()"); }
}
