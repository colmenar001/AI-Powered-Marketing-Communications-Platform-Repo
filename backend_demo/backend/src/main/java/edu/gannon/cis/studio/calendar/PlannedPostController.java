package edu.gannon.cis.studio.calendar;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import java.time.LocalDate;
import java.time.format.DateTimeParseException;
import java.util.List;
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
import org.springframework.web.bind.annotation.RestController;

/** Planned posts on the content calendar. Each faculty member sees and changes only their own. */
@RestController
@RequestMapping("/api/planned")
public class PlannedPostController {
    public record Body(String title, String date, String channel, String contentType, String note) {}
    public record Link(Long requestId) {}

    private static final String COLUMNS = "id, title, to_char(plan_date, 'YYYY-MM-DD') AS date, channel, content_type AS \"contentType\", note, request_id AS \"requestId\"";

    private final JdbcTemplate db;

    public PlannedPostController(JdbcTemplate db) { this.db = db; }

    @GetMapping
    public List<Map<String, Object>> list(@AuthenticationPrincipal Session user) {
        faculty(user);
        return db.queryForList("SELECT " + COLUMNS + " FROM planned_post WHERE owner_id = ? ORDER BY plan_date, id", user.userId());
    }

    @PostMapping
    public Map<String, Object> add(@AuthenticationPrincipal Session user, @RequestBody Body b) {
        faculty(user);
        Object[] v = values(b);
        return db.queryForMap("INSERT INTO planned_post (owner_id, title, plan_date, channel, content_type, note) VALUES (?, ?, ?, ?, ?, ?) RETURNING " + COLUMNS,
            user.userId(), v[0], v[1], v[2], v[3], v[4]);
    }

    @PutMapping("/{id}")
    public Map<String, Object> update(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody Body b) {
        faculty(user);
        Object[] v = values(b);
        int n = db.update("UPDATE planned_post SET title = ?, plan_date = ?, channel = ?, content_type = ?, note = ? WHERE id = ? AND owner_id = ?",
            v[0], v[1], v[2], v[3], v[4], id, user.userId());
        if (n == 0) throw notFound(id);
        return db.queryForMap("SELECT " + COLUMNS + " FROM planned_post WHERE id = ?", id);
    }

    @DeleteMapping("/{id}")
    public void delete(@AuthenticationPrincipal Session user, @PathVariable long id) {
        faculty(user);
        if (db.update("DELETE FROM planned_post WHERE id = ? AND owner_id = ?", id, user.userId()) == 0) throw notFound(id);
    }

    /**
     * Called once a request is made from a planned item. An item for one channel becomes tied to that request.
     * An item for both channels keeps waiting for the other one.
     */
    @PostMapping("/{id}/link")
    public void link(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody Link body) {
        faculty(user);
        var channels = db.queryForList("SELECT channel FROM content_request WHERE id = ? AND owner_id = ?", String.class, body.requestId(), user.userId());
        if (channels.isEmpty()) throw ApiException.notFound("That request was not found.");
        int n = db.update("UPDATE planned_post SET " +
            "request_id = CASE WHEN channel = 'both' THEN request_id ELSE ? END, " +
            "channel = CASE WHEN channel <> 'both' THEN channel WHEN ? = 'instagram' THEN 'website' ELSE 'instagram' END " +
            "WHERE id = ? AND owner_id = ?", body.requestId(), channels.get(0), id, user.userId());
        if (n == 0) throw notFound(id);
    }

    private static Object[] values(Body b) {
        String title = b.title() == null ? "" : b.title().trim();
        if (title.isEmpty() || title.length() > 120) throw ApiException.badRequest("Give the plan a title of up to 120 characters.");
        LocalDate date;
        try { date = LocalDate.parse(b.date() == null ? "" : b.date()); }
        catch (DateTimeParseException e) { throw ApiException.badRequest("Pick a date."); }
        if (b.channel() == null || !Set.of("website", "instagram", "both").contains(b.channel())) throw ApiException.badRequest("Pick Website, Instagram or both.");
        String type = b.contentType() == null ? "" : b.contentType().trim();
        if (type.isEmpty() || type.length() > 60) throw ApiException.badRequest("Pick a source type.");
        String note = b.note() == null || b.note().isBlank() ? null : b.note().trim();
        if (note != null && note.length() > 500) throw ApiException.badRequest("Keep the note under 500 characters.");
        return new Object[]{title, date, b.channel(), type, note};
    }

    private static void faculty(Session user) {
        if (!"FACULTY".equals(user.role())) throw ApiException.forbidden("Only faculty plan posts.");
    }

    private static ApiException notFound(long id) { return ApiException.notFound("Planned post " + id + " was not found."); }
}
