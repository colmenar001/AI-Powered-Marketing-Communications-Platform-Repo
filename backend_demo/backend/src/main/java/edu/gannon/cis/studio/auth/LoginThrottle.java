package edu.gannon.cis.studio.auth;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import org.springframework.stereotype.Component;

/**
 * Login lockout. After MAX_FAILURES wrong passwords or 2FA codes within WINDOW, that email is locked for LOCK.
 * Applies to unknown emails too, so the lock does not reveal which accounts exist.
 * Kept in memory on purpose: a restart can only unlock, and restarting the server is not something an attacker can do.
 */
@Component
public class LoginThrottle {
    static final int MAX_FAILURES = 5;
    static final Duration WINDOW = Duration.ofMinutes(15);
    static final Duration LOCK = Duration.ofSeconds(30);   // short because this is a demo

    private final Clock clock;
    private final Map<String, Deque<Instant>> failures = new ConcurrentHashMap<>();
    private final Map<String, Instant> lockedUntil = new ConcurrentHashMap<>();

    public LoginThrottle() { this(Clock.systemUTC()); }
    LoginThrottle(Clock clock) { this.clock = clock; }

    /** Seconds left on the lock, or 0 if the account may try. */
    public long secondsLocked(String email) {
        Instant until = lockedUntil.get(email);
        if (until == null) return 0;
        long left = Duration.between(clock.instant(), until).toSeconds() + 1;
        if (left <= 0) { lockedUntil.remove(email); return 0; }
        return left;
    }

    public void failed(String email) {
        Instant now = clock.instant();
        Deque<Instant> q = failures.computeIfAbsent(email, k -> new ArrayDeque<>());
        synchronized (q) {
            while (!q.isEmpty() && q.peekFirst().isBefore(now.minus(WINDOW))) q.pollFirst();
            q.addLast(now);
            if (q.size() >= MAX_FAILURES) { lockedUntil.put(email, now.plus(LOCK)); q.clear(); }
        }
    }

    public void succeeded(String email) { failures.remove(email); lockedUntil.remove(email); }
}
