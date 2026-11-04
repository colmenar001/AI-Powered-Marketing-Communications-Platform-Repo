package edu.gannon.cis.studio.auth;

import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Keeps sign-in state in memory (fine for one server and a demo).
 * Step 1 (password OK) gives a short-lived pending token; step 2 (2FA OK) gives the session token.
 */
@Component
public class SessionStore {
    private record Pending(long userId, Instant expires) {}
    private record Active(Session session, Instant expires) {}

    private final Map<String, Pending> pending = new ConcurrentHashMap<>();
    private final Map<String, Active> active = new ConcurrentHashMap<>();
    private final SecureRandom random = new SecureRandom();

    private String newToken() {
        byte[] b = new byte[32];
        random.nextBytes(b);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(b);
    }

    public String startPending(long userId) {
        String t = newToken();
        pending.put(t, new Pending(userId, Instant.now().plusSeconds(300)));
        return t;
    }

    public Long takePending(String token) {
        Pending p = token == null ? null : pending.remove(token);
        return p != null && p.expires().isAfter(Instant.now()) ? p.userId() : null;
    }

    public String startSession(Session s) {
        String t = newToken();
        active.put(t, new Active(s, Instant.now().plusSeconds(8 * 3600)));
        return t;
    }

    public Session find(String token) {
        Active a = token == null ? null : active.get(token);
        if (a == null) return null;
        if (a.expires().isBefore(Instant.now())) { active.remove(token); return null; }
        return a.session();
    }
}
