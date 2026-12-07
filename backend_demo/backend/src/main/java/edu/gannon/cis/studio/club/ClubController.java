package edu.gannon.cis.studio.club;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.AuditLog;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

/** Student clubs. Anyone can read the active ones (public site, no sign-in); only an Admin can add, change or retire a club. */
@RestController
@RequestMapping("/api")
public class ClubController {
    public record ClubBody(String name, String category, String description, String meets, String location, String contactEmail,
                           String website, String source, Boolean active) {}

    static final Set<String> CATEGORIES = Set.of("tech", "academic", "arts", "sports", "culture", "service", "other");
    private static final String COLUMNS = "id, name, category, description, meets, location, contact_email AS \"contactEmail\", website, source, active";

    private final JdbcTemplate db;
    private final AuditLog audit;

    public ClubController(JdbcTemplate db, AuditLog audit) { this.db = db; this.audit = audit; }

    @GetMapping("/public/clubs")
    public List<Map<String, Object>> publicList() {
        return db.queryForList("SELECT " + COLUMNS + " FROM club WHERE active ORDER BY lower(name)");
    }

    @GetMapping("/clubs")
    public List<Map<String, Object>> adminList(@AuthenticationPrincipal Session user) {
        requireAdmin(user);
        return db.queryForList("SELECT " + COLUMNS + " FROM club ORDER BY active DESC, lower(name)");
    }

    @PostMapping("/clubs")
    public Map<String, Object> add(@AuthenticationPrincipal Session user, @RequestBody ClubBody b) {
        requireAdmin(user);
        Clean c = validate(b);
        try {
            long id = db.queryForObject("INSERT INTO club (name, category, description, meets, location, contact_email, website, source, active) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id", Long.class, c.name, c.category, c.description, c.meets, c.location, c.email, c.website, c.source, c.active);
            audit.log(user.email(), "CLUB_ADDED", c.name);
            return one(id);
        } catch (DuplicateKeyException e) { throw ApiException.conflict("A club named " + c.name + " already exists."); }
    }

    @PutMapping("/clubs/{id}")
    public Map<String, Object> update(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody ClubBody b) {
        requireAdmin(user);
        Clean c = validate(b);
        try {
            if (db.update("UPDATE club SET name = ?, category = ?, description = ?, meets = ?, location = ?, contact_email = ?, website = ?, source = ?, active = ? WHERE id = ?",
                    c.name, c.category, c.description, c.meets, c.location, c.email, c.website, c.source, c.active, id) == 0) throw ApiException.notFound("Club " + id + " was not found.");
        } catch (DuplicateKeyException e) { throw ApiException.conflict("A club named " + c.name + " already exists."); }
        audit.log(user.email(), "CLUB_UPDATED", "club " + id);
        return one(id);
    }

    /** Retire, not delete: the club disappears from the lists and the picker, and posts that named it keep working. */
    @DeleteMapping("/clubs/{id}")
    public Map<String, Object> retire(@AuthenticationPrincipal Session user, @PathVariable long id) {
        requireAdmin(user);
        if (db.update("UPDATE club SET active = FALSE WHERE id = ?", id) == 0) throw ApiException.notFound("Club " + id + " was not found.");
        audit.log(user.email(), "CLUB_RETIRED", "club " + id);
        return Map.of("id", id, "active", false);
    }

    private Map<String, Object> one(long id) {
        List<Map<String, Object>> r = db.queryForList("SELECT " + COLUMNS + " FROM club WHERE id = ?", id);
        if (r.isEmpty()) throw ApiException.notFound("Club " + id + " was not found.");
        return r.get(0);
    }

    record Clean(String name, String category, String description, String meets, String location, String email, String website, String source, boolean active) {}

    /** The same rules the database enforces, checked first so the Admin gets a clear message. */
    static Clean validate(ClubBody b) {
        if (b == null) throw ApiException.badRequest("Send the club to save.");
        String name = trim(b.name());
        if (name == null || name.length() < 2 || name.length() > 80) throw ApiException.badRequest("Enter the club name (2 to 80 characters).");
        String category = b.category() == null ? "" : b.category().trim().toLowerCase();
        if (!CATEGORIES.contains(category)) throw ApiException.badRequest("Category must be one of " + new java.util.TreeSet<>(CATEGORIES) + ".");
        String description = trim(b.description());
        if (description == null || description.length() > 500) throw ApiException.badRequest("Describe the club in 1 to 500 characters.");
        String meets = limit(trim(b.meets()), 120, "When it meets");
        String location = limit(trim(b.location()), 120, "The location");
        String email = limit(trim(b.contactEmail()), 120, "The contact email");
        if (email != null && !email.matches("[^@\\s]+@[^@\\s]+\\.[^@\\s]+")) throw ApiException.badRequest("Enter a valid contact email, or leave it empty.");
        String website = limit(trim(b.website()), 200, "The website");
        if (website != null && !website.matches("(?i)https?://\\S+")) throw ApiException.badRequest("The website must start with http:// or https://.");
        String source = b.source() == null || b.source().isBlank() ? "official" : b.source().trim().toLowerCase();
        if (!Set.of("official", "sample").contains(source)) throw ApiException.badRequest("Source must be official or sample.");
        return new Clean(name, category, description, meets, location, email, website, source, b.active() == null || b.active());
    }

    private static String trim(String s) { return s == null || s.isBlank() ? null : s.trim(); }
    private static String limit(String s, int max, String what) {
        if (s != null && s.length() > max) throw ApiException.badRequest(what + " can be at most " + max + " characters.");
        return s;
    }
    static void requireAdmin(Session user) {
        if (user == null || !"ADMIN".equals(user.role())) throw ApiException.forbidden("Only an Admin can change clubs.");
    }
}
