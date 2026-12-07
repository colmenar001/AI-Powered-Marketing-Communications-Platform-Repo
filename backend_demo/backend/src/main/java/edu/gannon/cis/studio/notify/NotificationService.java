package edu.gannon.cis.studio.notify;

import java.util.List;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

/**
 * Decision, schedule and overdue emails. Each email is first saved in the NOTIFICATION table (status queued),
 * then sent over SMTP (Gannon email in production). A failed send stays in the table and is retried up to 3 times,
 * so a mail outage never loses a decision.
 */
@Component
public class NotificationService {
    private static final Logger log = LoggerFactory.getLogger(NotificationService.class);
    private static final int MAX_ATTEMPTS = 3;

    private final JdbcTemplate db;
    private final JavaMailSender mail;
    private final String from;

    public NotificationService(JdbcTemplate db, JavaMailSender mail, @Value("${studio.mail.from:cis-studio@gannon.edu}") String from) {
        this.db = db; this.mail = mail; this.from = from;
    }

    /** type is decision, scheduled or overdue. Queues the email for the request's owner and tries to send it right away. */
    public void notifyOwner(long requestId, String type, String subject, String body) {
        List<Long> owner = db.queryForList("SELECT owner_id FROM content_request WHERE id = ?", Long.class, requestId);
        if (owner.isEmpty()) return;
        db.update("INSERT INTO notification (user_id, type, request_id, subject, body) VALUES (?, ?, ?, ?, ?)", owner.get(0), type, requestId, subject, body);
        flush();
    }

    @Scheduled(fixedDelay = 60_000, initialDelay = 30_000)
    public void flush() {
        List<Map<String, Object>> due = db.queryForList(
            "SELECT n.id, n.subject, n.body, u.email FROM notification n JOIN app_user u ON u.id = n.user_id WHERE n.status = 'queued' ORDER BY n.id LIMIT 50");
        for (Map<String, Object> n : due) {
            long id = ((Number) n.get("id")).longValue();
            try {
                SimpleMailMessage m = new SimpleMailMessage();
                m.setFrom(from);
                m.setTo((String) n.get("email"));
                m.setSubject((String) n.get("subject"));
                m.setText((String) n.get("body"));
                mail.send(m);
                db.update("UPDATE notification SET status = 'sent', attempts = attempts + 1, sent_at = now() WHERE id = ?", id);
                log.info("[Email] sent notification {} to {}", id, n.get("email"));
            } catch (Exception e) {
                db.update("UPDATE notification SET attempts = attempts + 1, status = CASE WHEN attempts + 1 >= ? THEN 'failed' ELSE 'queued' END WHERE id = ?", MAX_ATTEMPTS, id);
                log.warn("[Email] could not send notification {}: {}", id, e.getMessage());
            }
        }
    }
}
