package edu.gannon.cis.studio.calendar;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.AuditLog;
import java.time.Instant;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/**
 * The academic calendar. Anyone can read it (public site, no sign-in); only an Admin can change it.
 * The public read endpoints return active entries only; a downloadable .ics file lets students add it to their own calendar.
 */
@RestController
@RequestMapping("/api")
public class AcademicCalendarController {
    public record EventBody(String title, String category, String term, String start, String end, String description, String source, Boolean active) {}

    static final Set<String> CATEGORIES = Set.of("classes", "deadline", "break", "exams", "event");
    private static final String COLUMNS = "id, title, category, term, to_char(start_date, 'YYYY-MM-DD') AS start, " +
        "to_char(end_date, 'YYYY-MM-DD') AS \"end\", description, source, active";

    private final JdbcTemplate db;
    private final AuditLog audit;

    public AcademicCalendarController(JdbcTemplate db, AuditLog audit) { this.db = db; this.audit = audit; }

    // ---------------------------------------------------------------- public
    @GetMapping("/public/academic-calendar")
    public List<Map<String, Object>> publicList(@RequestParam(required = false) String term) {
        return list(term, false);
    }

    @GetMapping(value = "/public/academic-calendar.ics", produces = "text/calendar;charset=UTF-8")
    public ResponseEntity<String> ics(@RequestParam(required = false) String term) {
        return ResponseEntity.ok().header("Content-Disposition", "attachment; filename=\"gannon-cis-academic-calendar.ics\"")
            .body(Ics.build(list(term, false), Instant.now()));
    }

    // ---------------------------------------------------------------- Admin
    @GetMapping("/academic-calendar")
    public List<Map<String, Object>> adminList(@AuthenticationPrincipal Session user) {
        requireAdmin(user);
        return list(null, true);
    }

    @PostMapping("/academic-calendar")
    public Map<String, Object> add(@AuthenticationPrincipal Session user, @RequestBody EventBody b) {
        requireAdmin(user);
        Clean c = validate(b);
        Map<String, Object> row = db.queryForMap(
            "INSERT INTO academic_event (title, category, term, start_date, end_date, description, source, active) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
            c.title, c.category, c.term, java.sql.Date.valueOf(c.start), c.end == null ? null : java.sql.Date.valueOf(c.end), c.description, c.source, c.active);
        long id = ((Number) row.get("id")).longValue();
        audit.log(user.email(), "CALENDAR_ADDED", c.title + " (" + c.start + ")");
        return one(id);
    }

    @PutMapping("/academic-calendar/{id}")
    public Map<String, Object> update(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody EventBody b) {
        requireAdmin(user);
        Clean c = validate(b);
        if (db.update("UPDATE academic_event SET title = ?, category = ?, term = ?, start_date = ?, end_date = ?, description = ?, source = ?, active = ? WHERE id = ?",
                c.title, c.category, c.term, java.sql.Date.valueOf(c.start), c.end == null ? null : java.sql.Date.valueOf(c.end), c.description, c.source, c.active, id) == 0)
            throw ApiException.notFound("Calendar entry " + id + " was not found.");
        audit.log(user.email(), "CALENDAR_UPDATED", "entry " + id);
        return one(id);
    }

    @DeleteMapping("/academic-calendar/{id}")
    public Map<String, Object> delete(@AuthenticationPrincipal Session user, @PathVariable long id) {
        requireAdmin(user);
        if (db.update("DELETE FROM academic_event WHERE id = ?", id) == 0) throw ApiException.notFound("Calendar entry " + id + " was not found.");
        audit.log(user.email(), "CALENDAR_DELETED", "entry " + id);
        return Map.of("id", id, "deleted", true);
    }

    // ---------------------------------------------------------------- helpers
    private List<Map<String, Object>> list(String term, boolean includeRetired) {
        List<Object> args = new ArrayList<>();
        StringBuilder sql = new StringBuilder("SELECT " + COLUMNS + " FROM academic_event WHERE TRUE");
        if (!includeRetired) sql.append(" AND active");
        if (term != null && !term.isBlank()) { sql.append(" AND term = ?"); args.add(term.trim()); }
        sql.append(" ORDER BY start_date, end_date NULLS FIRST, id");
        return db.queryForList(sql.toString(), args.toArray());
    }

    private Map<String, Object> one(long id) {
        List<Map<String, Object>> r = db.queryForList("SELECT " + COLUMNS + " FROM academic_event WHERE id = ?", id);
        if (r.isEmpty()) throw ApiException.notFound("Calendar entry " + id + " was not found.");
        return r.get(0);
    }

    record Clean(String title, String category, String term, LocalDate start, LocalDate end, String description, String source, boolean active) {}

    /** Every rule the database also enforces, checked first so the Admin gets a clear message instead of a database error. */
    static Clean validate(EventBody b) {
        if (b == null) throw ApiException.badRequest("Send the calendar entry to save.");
        String title = b.title() == null ? "" : b.title().trim();
        if (title.isEmpty() || title.length() > 120) throw ApiException.badRequest("Enter a title (up to 120 characters).");
        String category = b.category() == null ? "" : b.category().trim().toLowerCase();
        if (!CATEGORIES.contains(category)) throw ApiException.badRequest("Category must be one of " + new java.util.TreeSet<>(CATEGORIES) + ".");
        String term = b.term() == null ? "" : b.term().trim();
        if (term.isEmpty() || term.length() > 40) throw ApiException.badRequest("Enter the term, for example Fall 2026 (up to 40 characters).");
        LocalDate start = date(b.start(), "start"), end = b.end() == null || b.end().isBlank() ? null : date(b.end(), "end");
        if (end != null && end.isBefore(start)) throw ApiException.badRequest("The end date cannot be before the start date.");
        if (end != null && end.equals(start)) end = null;
        String description = b.description() == null || b.description().isBlank() ? null : b.description().trim();
        if (description != null && description.length() > 500) throw ApiException.badRequest("The description can be at most 500 characters.");
        String source = b.source() == null || b.source().isBlank() ? "official" : b.source().trim().toLowerCase();
        if (!Set.of("official", "sample").contains(source)) throw ApiException.badRequest("Source must be official or sample.");
        return new Clean(title, category, term, start, end, description, source, b.active() == null || b.active());
    }

    private static LocalDate date(String v, String what) {
        try { return LocalDate.parse(v == null ? "" : v.trim()); }
        catch (DateTimeParseException e) { throw ApiException.badRequest("Enter the " + what + " date as YYYY-MM-DD."); }
    }

    static void requireAdmin(Session user) {
        if (user == null || !"ADMIN".equals(user.role())) throw ApiException.forbidden("Only an Admin can change the academic calendar.");
    }
}
