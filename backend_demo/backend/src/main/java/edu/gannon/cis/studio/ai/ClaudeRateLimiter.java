package edu.gannon.cis.studio.ai;

import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.config.ClaudeProperties;
import java.time.Duration;
import java.time.Instant;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Limits how often the server calls Claude, so a double-click or a script can't run up the API bill.
 * Two limits (application.yml, claude.rate-limit): per user per minute, and for the whole server per day.
 * Calls are recorded in the CLAUDE_CALL table, so a restart no longer resets the limits.
 */
@Component
public class ClaudeRateLimiter {
    private static final Logger log = LoggerFactory.getLogger(ClaudeRateLimiter.class);

    private final ClaudeProperties.RateLimit limits;
    private final JdbcTemplate db;

    public ClaudeRateLimiter(ClaudeProperties props, JdbcTemplate db) { this.limits = props.rateLimit(); this.db = db; }

    /** Call before each Claude request. Throws 429 with a message the user can act on when a limit is reached. */
    public synchronized void acquire(String user) {
        Integer today = db.queryForObject("SELECT count(*) FROM claude_call WHERE called_at >= date_trunc('day', now())", Integer.class);
        if (today != null && today >= limits.perDay()) {
            log.warn("[Rate limit] {}: daily limit of {} AI calls reached", user, limits.perDay());
            throw new ApiException(429, "The daily limit of " + limits.perDay() + " AI requests was reached. Try again tomorrow.");
        }
        var times = db.queryForList("SELECT called_at FROM claude_call WHERE user_email = ? AND called_at > now() - interval '60 seconds' ORDER BY called_at", user);
        if (times.size() >= limits.perUserPerMinute()) {
            Instant first = ((java.sql.Timestamp) times.get(0).get("called_at")).toInstant();
            long wait = Math.max(1, Duration.between(Instant.now(), first.plusSeconds(60)).toSeconds() + 1);
            log.warn("[Rate limit] {}: {} AI calls in the last minute", user, times.size());
            throw new ApiException(429, "Too many AI requests. Try again in " + wait + " seconds.");
        }
        db.update("INSERT INTO claude_call (user_email) VALUES (?)", user);
    }
}
