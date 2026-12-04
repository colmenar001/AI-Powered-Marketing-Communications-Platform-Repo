package edu.gannon.cis.studio.maintenance;

import java.util.LinkedHashMap;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Keeps the database from growing forever: once a day it deletes audit-log rows older than the audit retention period
 * and AI-usage rows older than the usage period. Both periods are settings (days). A value of 0 or less turns that clean-up
 * off, and a value under 30 days is raised to 30 so a typo can never wipe recent history.
 */
@Component
public class RetentionJob {
    private static final Logger log = LoggerFactory.getLogger(RetentionJob.class);
    static final int MIN_DAYS = 30;

    private final JdbcTemplate db;
    private final int auditDays, claudeCallDays;

    public RetentionJob(JdbcTemplate db,
                        @Value("${studio.retention.audit-days:365}") int auditDays,
                        @Value("${studio.retention.claude-call-days:90}") int claudeCallDays) {
        this.db = db; this.auditDays = auditDays; this.claudeCallDays = claudeCallDays;
    }

    static int effective(int days) { return days <= 0 ? 0 : Math.max(MIN_DAYS, days); }

    @Scheduled(cron = "${studio.retention.cron:0 30 3 * * *}")
    public void scheduled() {
        try { purge(); } catch (RuntimeException e) { log.warn("Retention clean-up failed: {}", e.getMessage()); }
    }

    /** Runs the clean-up now and returns how many rows were removed from each table. */
    public Map<String, Integer> purge() {
        Map<String, Integer> removed = new LinkedHashMap<>();
        int audit = effective(auditDays), calls = effective(claudeCallDays);
        removed.put("audit_log", audit == 0 ? 0 : db.update("DELETE FROM audit_log WHERE created_at < now() - make_interval(days => ?)", audit));
        removed.put("claude_call", calls == 0 ? 0 : db.update("DELETE FROM claude_call WHERE called_at < now() - make_interval(days => ?)", calls));
        if (removed.values().stream().anyMatch(n -> n > 0)) log.info("Retention clean-up removed {}", removed);
        return removed;
    }
}
