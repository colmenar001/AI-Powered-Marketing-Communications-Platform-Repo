package edu.gannon.cis.studio.catalog;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.AuditLog;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * The things an Admin maintains: departments, graphic templates, and the department knowledge base.
 * Reading needs a signed-in user; changing needs the ADMIN role (checked here and again in SecurityConfig).
 * The public knowledge base under /api/public/kb is read-only and never returns faculty-only entries.
 */
@RestController
@RequestMapping("/api")
public class CatalogController {
    public record DepartmentBody(String code, String name) {}
    public record TemplateBody(String name, String channel, Integer width, Integer height, Boolean active, Long departmentId) {}
    public record KbBody(String heading, String text, String audience, String category, String source, Long departmentId) {}

    static final Set<String> CHANNELS = Set.of("website", "newsletter", "instagram", "linkedin");
    static final Set<String> AUDIENCES = Set.of("student", "faculty", "all");

    private final JdbcTemplate db;
    private final AuditLog audit;

    public CatalogController(JdbcTemplate db, AuditLog audit) { this.db = db; this.audit = audit; }

    // ---------------------------------------------------------------- departments
    @GetMapping({"/departments", "/public/departments"})
    public List<Map<String, Object>> departments() {
        return db.queryForList("SELECT id, code, name FROM department ORDER BY name");
    }

    @PostMapping("/departments")
    public Map<String, Object> addDepartment(@AuthenticationPrincipal Session user, @RequestBody DepartmentBody b) {
        requireAdmin(user);
        String code = b.code() == null ? "" : b.code().trim().toUpperCase(Locale.ROOT);
        String name = b.name() == null ? "" : b.name().trim();
        if (!code.matches("[A-Z0-9]{2,10}")) throw ApiException.badRequest("The department code must be 2 to 10 letters or digits.");
        if (name.isEmpty() || name.length() > 80) throw ApiException.badRequest("Enter a department name (up to 80 characters).");
        if (db.queryForObject("SELECT count(*) FROM department WHERE code = ?", Integer.class, code) > 0)
            throw ApiException.conflict("A department with the code " + code + " already exists.");
        Map<String, Object> row = db.queryForMap("INSERT INTO department (code, name) VALUES (?, ?) RETURNING id, code, name", code, name);
        audit.log(user.email(), "DEPARTMENT_ADDED", code);
        return row;
    }

    // ---------------------------------------------------------------- graphic templates
    @GetMapping("/templates")
    public List<Map<String, Object>> templates(@AuthenticationPrincipal Session user, @RequestParam(defaultValue = "false") boolean all) {
        boolean includeRetired = all && "ADMIN".equals(user.role());
        return db.queryForList(
            "SELECT id, name, channel, width, height, active, department_id AS \"departmentId\" FROM graphic_template " +
            "WHERE (department_id IS NULL OR department_id = ?) " + (includeRetired ? "" : "AND active ") + "ORDER BY id",
            departmentOf(user));
    }

    @PostMapping("/templates")
    public Map<String, Object> addTemplate(@AuthenticationPrincipal Session user, @RequestBody TemplateBody b) {
        requireAdmin(user);
        String name = cleanName(b.name());
        String channel = b.channel() == null ? "website" : b.channel().toLowerCase(Locale.ROOT);
        if (!CHANNELS.contains(channel)) throw ApiException.badRequest("Channel must be one of " + CHANNELS + ".");
        int w = b.width() == null ? 1200 : b.width(), h = b.height() == null ? 630 : b.height();
        if (w < 100 || w > 4000 || h < 100 || h > 4000) throw ApiException.badRequest("Width and height must be between 100 and 4000 pixels.");
        Long dept = b.departmentId() == null ? departmentOf(user) : b.departmentId();
        Map<String, Object> row = db.queryForMap(
            "INSERT INTO graphic_template (department_id, name, channel, width, height) VALUES (?, ?, ?, ?, ?) " +
            "RETURNING id, name, channel, width, height, active, department_id AS \"departmentId\"", dept, name, channel, w, h);
        audit.log(user.email(), "TEMPLATE_ADDED", name + " (" + channel + " " + w + "x" + h + ")");
        return row;
    }

    @PutMapping("/templates/{id}")
    public Map<String, Object> updateTemplate(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody TemplateBody b) {
        requireAdmin(user);
        var cur = db.queryForList("SELECT name, active FROM graphic_template WHERE id = ?", id);
        if (cur.isEmpty()) throw ApiException.notFound("Template " + id + " was not found.");
        String name = b.name() == null ? (String) cur.get(0).get("name") : cleanName(b.name());
        boolean active = b.active() == null ? (Boolean) cur.get(0).get("active") : b.active();
        db.update("UPDATE graphic_template SET name = ?, active = ? WHERE id = ?", name, active, id);
        audit.log(user.email(), active ? "TEMPLATE_UPDATED" : "TEMPLATE_RETIRED", "template " + id);
        return db.queryForMap("SELECT id, name, channel, width, height, active, department_id AS \"departmentId\" FROM graphic_template WHERE id = ?", id);
    }

    /** "Delete" retires the template. Posts that already used it keep their graphic. */
    @DeleteMapping("/templates/{id}")
    public Map<String, Object> retireTemplate(@AuthenticationPrincipal Session user, @PathVariable long id) {
        requireAdmin(user);
        if (db.update("UPDATE graphic_template SET active = false WHERE id = ?", id) == 0) throw ApiException.notFound("Template " + id + " was not found.");
        audit.log(user.email(), "TEMPLATE_RETIRED", "template " + id);
        return Map.of("id", id, "active", false);
    }

    // ---------------------------------------------------------------- knowledge base
    /** Signed-in users (faculty, approvers, admins) see every entry, including faculty-only ones. */
    @GetMapping("/kb")
    public List<Map<String, Object>> kb(@AuthenticationPrincipal Session user, @RequestParam(required = false) String q,
                                        @RequestParam(required = false) String audience, @RequestParam(required = false) Long department) {
        return search(q, audience, department == null ? departmentOf(user) : department, false);
    }

    /** Students need no account. Only entries marked student or all are returned. */
    @GetMapping("/public/kb")
    public List<Map<String, Object>> publicKb(@RequestParam(required = false) String q, @RequestParam(defaultValue = "CIS") String department) {
        var id = db.queryForList("SELECT id FROM department WHERE code = ?", Long.class, department.toUpperCase(Locale.ROOT));
        if (id.isEmpty()) throw ApiException.notFound("Department " + department + " was not found.");
        return search(q, "student", id.get(0), true);
    }

    @PostMapping("/kb")
    public Map<String, Object> addKb(@AuthenticationPrincipal Session user, @RequestBody KbBody b) {
        requireAdmin(user);
        check(b);
        Long dept = b.departmentId() == null ? departmentOf(user) : b.departmentId();
        Map<String, Object> row = db.queryForMap(
            "INSERT INTO kb_chunk (department_id, source, heading, text, audience, category) VALUES (?, ?, ?, ?, ?, ?) RETURNING id",
            dept, b.source() == null || b.source().isBlank() ? "admin" : b.source().trim(), b.heading().trim(), b.text().trim(), b.audience(), category(b));
        audit.log(user.email(), "KB_ADDED", "entry " + row.get("id"));
        return one(((Number) row.get("id")).longValue());
    }

    @PutMapping("/kb/{id}")
    public Map<String, Object> updateKb(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody KbBody b) {
        requireAdmin(user);
        check(b);
        if (db.update("UPDATE kb_chunk SET heading = ?, text = ?, audience = ?, category = ? WHERE id = ?",
                b.heading().trim(), b.text().trim(), b.audience(), category(b), id) == 0) throw ApiException.notFound("Entry " + id + " was not found.");
        audit.log(user.email(), "KB_UPDATED", "entry " + id);
        return one(id);
    }

    @DeleteMapping("/kb/{id}")
    public Map<String, Object> deleteKb(@AuthenticationPrincipal Session user, @PathVariable long id) {
        requireAdmin(user);
        if (db.update("DELETE FROM kb_chunk WHERE id = ?", id) == 0) throw ApiException.notFound("Entry " + id + " was not found.");
        audit.log(user.email(), "KB_DELETED", "entry " + id);
        return Map.of("id", id, "deleted", true);
    }

    // ---------------------------------------------------------------- helpers
    private List<Map<String, Object>> search(String q, String audience, long departmentId, boolean studentsOnly) {
        List<Object> args = new ArrayList<>();
        StringBuilder sql = new StringBuilder(
            "SELECT k.id, k.heading, k.text, k.audience, k.category, k.source, d.code AS department FROM kb_chunk k JOIN department d ON d.id = k.department_id WHERE k.department_id = ?");
        args.add(departmentId);
        // "student" also matches entries for everyone; "all" or empty means no audience filter (signed-in users only).
        if (studentsOnly || "student".equals(audience)) sql.append(" AND k.audience IN ('student', 'all')");
        else if ("faculty".equals(audience)) sql.append(" AND k.audience IN ('faculty', 'all')");
        boolean hasQuery = q != null && !q.isBlank();
        if (hasQuery) {
            sql.append(" AND k.tsv @@ websearch_to_tsquery('english', ?) ORDER BY ts_rank(k.tsv, websearch_to_tsquery('english', ?)) DESC LIMIT 50");
            args.add(q.trim()); args.add(q.trim());
        } else {
            sql.append(" ORDER BY k.category, k.heading LIMIT 100");
        }
        return db.queryForList(sql.toString(), args.toArray());
    }

    private Map<String, Object> one(long id) {
        return db.queryForMap("SELECT k.id, k.heading, k.text, k.audience, k.category, k.source, d.code AS department FROM kb_chunk k JOIN department d ON d.id = k.department_id WHERE k.id = ?", id);
    }

    private static void check(KbBody b) {
        if (b.heading() == null || b.heading().isBlank() || b.heading().length() > 120) throw ApiException.badRequest("Enter a heading (up to 120 characters).");
        if (b.text() == null || b.text().isBlank() || b.text().length() > 4000) throw ApiException.badRequest("Enter the text (up to 4,000 characters).");
        if (b.audience() == null || !AUDIENCES.contains(b.audience())) throw ApiException.badRequest("Audience must be student, faculty or all.");
    }

    private static String category(KbBody b) { return b.category() == null || b.category().isBlank() ? "General" : b.category().trim(); }

    private static String cleanName(String n) {
        if (n == null || n.isBlank() || n.trim().length() > 60) throw ApiException.badRequest("Enter a template name (up to 60 characters).");
        return n.trim();
    }

    private Long departmentOf(Session user) {
        Long d = db.query("SELECT department_id FROM app_user WHERE id = ?", rs -> rs.next() ? rs.getLong(1) : null, user.userId());
        return d == null ? 1L : d;
    }

    static void requireAdmin(Session user) {
        if (user == null || !"ADMIN".equals(user.role())) throw ApiException.forbidden("Only an Admin can change this.");
    }
}
