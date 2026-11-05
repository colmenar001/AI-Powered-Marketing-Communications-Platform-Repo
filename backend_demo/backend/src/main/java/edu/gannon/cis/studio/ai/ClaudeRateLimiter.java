package edu.gannon.cis.studio.ai;

import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.config.ClaudeProperties;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.HashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;

/**
 * Limits how often the server calls Claude, so a double-click or a script can't run up the API bill.
 * Two limits (application.yml, claude.rate-limit): per user per minute, and for the whole server per day.
 * Counts live in memory (fine for one server and a demo), so restarting the server resets them.
 */
@Component
public class ClaudeRateLimiter {
    private static final Logger log = LoggerFactory.getLogger(ClaudeRateLimiter.class);

    private final ClaudeProperties.RateLimit limits;
    private final Map<String, Deque<Instant>> recent = new HashMap<>();
    private LocalDate day = LocalDate.now();
    private int usedToday = 0;

    public ClaudeRateLimiter(ClaudeProperties props) { this.limits = props.rateLimit(); }

    /** Call before each Claude request. Throws 429 with a message the user can act on when a limit is reached. */
    public synchronized void acquire(String user) {
        Instant now = Instant.now();
        if (!LocalDate.now().equals(day)) { day = LocalDate.now(); usedToday = 0; }
        if (usedToday >= limits.perDay()) {
            log.warn("[Rate limit] {}: daily limit of {} AI calls reached", user, limits.perDay());
            throw new ApiException(429, "The daily limit of " + limits.perDay() + " AI requests was reached. Try again tomorrow.");
        }
        Deque<Instant> calls = recent.computeIfAbsent(user, k -> new ArrayDeque<>());
        while (!calls.isEmpty() && calls.peekFirst().isBefore(now.minusSeconds(60))) calls.pollFirst();
        if (calls.size() >= limits.perUserPerMinute()) {
            long wait = Duration.between(now, calls.peekFirst().plusSeconds(60)).toSeconds() + 1;
            log.warn("[Rate limit] {}: {} AI calls in the last minute", user, calls.size());
            throw new ApiException(429, "Too many AI requests. Try again in " + wait + " seconds.");
        }
        calls.addLast(now);
        usedToday++;
    }
}
