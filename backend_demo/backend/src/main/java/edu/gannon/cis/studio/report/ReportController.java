package edu.gannon.cis.studio.report;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Numbers for the Reports page: how many posts there are per channel, status, content type, template and club, and how many
 * were published each month. Approvers see their own department; an Admin sees every department. Faculty get 403.
 */
@RestController
@RequestMapping("/api/reports")
public class ReportController {
    private static final List<String> STATUSES = List.of("Draft", "Needs review", "In review", "Sent back", "Approved", "Scheduled", "Published", "Posted");

    private final JdbcTemplate db;

    public ReportController(JdbcTemplate db) { this.db = db; }

    @GetMapping("/summary")
    public Map<String, Object> summary(@AuthenticationPrincipal Session user) {
        if (user == null || !("ADMIN".equals(user.role()) || "APPROVER".equals(user.role())))
            throw ApiException.forbidden("Only an Approver or an Admin can open reports.");
        boolean admin = "ADMIN".equals(user.role());
        Long dept = admin ? null : db.queryForObject("SELECT coalesce(department_id, 1) FROM app_user WHERE id = ?", Long.class, user.userId());
        // For an approver every query is limited to their department. For an Admin the filter matches every row.
        String scope = " (CAST(? AS BIGINT) IS NULL OR r.department_id = ?) ";
        Object[] a = {dept, dept};

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("scope", admin ? "All departments" : db.queryForObject("SELECT name FROM department WHERE id = ?", String.class, dept));
        out.put("total", db.queryForObject("SELECT count(*) FROM content_request r WHERE" + scope, Integer.class, a));

        Map<String, Integer> byStatus = new LinkedHashMap<>();
        STATUSES.forEach(s -> byStatus.put(s, 0));
        db.queryForList("SELECT r.status AS k, count(*) AS n FROM content_request r WHERE" + scope + "GROUP BY r.status", a)
            .forEach(row -> byStatus.merge(String.valueOf(row.get("k")), ((Number) row.get("n")).intValue(), Integer::sum));
        out.put("byStatus", pairs(byStatus));

        out.put("byChannel", rows("SELECT r.channel AS label, count(*) AS count FROM content_request r WHERE" + scope + "GROUP BY r.channel ORDER BY count(*) DESC, r.channel", a));
        // Channel by status, so you can see for example how many Instagram posts are still waiting for approval.
        out.put("channelByStatus", rows("SELECT r.channel AS channel, r.status AS status, count(*) AS count FROM content_request r WHERE" + scope + "GROUP BY r.channel, r.status ORDER BY r.channel, r.status", a));
        out.put("byType", rows("SELECT r.content_type AS label, count(*) AS count FROM content_request r WHERE" + scope + "GROUP BY r.content_type ORDER BY count(*) DESC, r.content_type", a));
        out.put("topTemplates", rows("SELECT coalesce(t.name, 'Unknown') AS label, count(*) AS count FROM content_request r LEFT JOIN graphic_template t ON t.id = r.template WHERE" + scope +
            "GROUP BY t.name ORDER BY count(*) DESC, t.name LIMIT 5", a));
        out.put("topClubs", rows("SELECT c.name AS label, count(*) AS count FROM content_request r JOIN club c ON c.id = r.club_id WHERE" + scope + "GROUP BY c.name ORDER BY count(*) DESC, c.name LIMIT 5", a));
        if (admin) out.put("byDepartment", rows("SELECT d.code AS label, count(r.id) AS count FROM department d LEFT JOIN content_request r ON r.department_id = d.id GROUP BY d.code ORDER BY count(r.id) DESC, d.code"));
        out.put("publishedByMonth", rows("SELECT to_char(date_trunc('month', r.publish_on), 'YYYY-MM') AS label, count(*) AS count FROM content_request r " +
            "WHERE r.status IN ('Published', 'Posted') AND r.publish_on >= date_trunc('month', current_date) - interval '5 months' AND" + scope + "GROUP BY 1 ORDER BY 1", a));
        out.put("waitingForReview", db.queryForObject("SELECT count(*) FROM content_request r WHERE r.status IN ('Needs review', 'In review') AND" + scope, Integer.class, a));
        out.put("sentBack", db.queryForObject("SELECT count(*) FROM content_request r WHERE r.status = 'Sent back' AND" + scope, Integer.class, a));
        return out;
    }

    private List<Map<String, Object>> rows(String sql, Object... args) { return db.queryForList(sql, args); }

    private static List<Map<String, Object>> pairs(Map<String, Integer> m) {
        return m.entrySet().stream().map(e -> Map.<String, Object>of("label", e.getKey(), "count", e.getValue())).toList();
    }
}
