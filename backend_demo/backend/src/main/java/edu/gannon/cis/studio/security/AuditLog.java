package edu.gannon.cis.studio.security;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/** Writes who did what, and when, to the AUDIT_LOG table. */
@Component
public class AuditLog {
    private final JdbcTemplate db;

    public AuditLog(JdbcTemplate db) { this.db = db; }

    public void log(String email, String action, String detail) {
        db.update("INSERT INTO audit_log (user_email, action, detail) VALUES (?, ?, ?)", email, action, detail);
    }
}
