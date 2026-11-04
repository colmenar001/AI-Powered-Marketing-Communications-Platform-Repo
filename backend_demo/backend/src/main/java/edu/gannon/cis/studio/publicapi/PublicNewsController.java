package edu.gannon.cis.studio.publicapi;

import edu.gannon.cis.studio.common.ApiException;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read-only API for the public CIS News website. No sign-in, GET only,
 * and it returns ONLY posts that were approved and whose publish date has come.
 */
@RestController
@RequestMapping("/api/public")
public class PublicNewsController {
    private static final String PUBLISHED = """
        SELECT r.id, r.content_type, r.template, r.graphic_headline, r.publish_on,
               d.headline, d.summary, d.body, d.cta, d.alt_text
        FROM content_request r
        JOIN draft d ON d.request_id = r.id AND d.version = (SELECT max(version) FROM draft WHERE request_id = r.id)
        WHERE r.status IN ('Published', 'Scheduled') AND r.publish_on <= current_date
        """;

    private final JdbcTemplate db;

    public PublicNewsController(JdbcTemplate db) { this.db = db; }

    @GetMapping("/news")
    public List<Map<String, Object>> news() {
        return db.queryForList(PUBLISHED + " ORDER BY r.publish_on DESC, r.id DESC").stream().map(this::post).toList();
    }

    @GetMapping("/news/{slug}")
    public Map<String, Object> one(@PathVariable String slug) {
        long id;
        try { id = Long.parseLong(slug.split("-")[0]); } catch (NumberFormatException e) { throw ApiException.notFound("Story not found."); }
        var rows = db.queryForList(PUBLISHED + " AND r.id = ?", id);
        if (rows.isEmpty()) throw ApiException.notFound("Story not found.");
        return post(rows.get(0));
    }

    private Map<String, Object> post(Map<String, Object> r) {
        long id = ((Number) r.get("id")).longValue();
        String headline = (String) r.get("headline");
        Map<String, Object> p = new LinkedHashMap<>();
        p.put("id", id);
        p.put("slug", id + "-" + headline.toLowerCase(Locale.ROOT).replaceAll("[^a-z0-9]+", "-").replaceAll("(^-|-$)", ""));
        p.put("contentType", r.get("content_type"));
        p.put("template", r.get("template"));
        p.put("graphicHeadline", r.get("graphic_headline"));
        p.put("publishedOn", r.get("publish_on").toString());
        p.put("headline", headline);
        p.put("summary", r.get("summary"));
        p.put("body", r.get("body"));
        p.put("cta", r.get("cta"));
        p.put("altText", r.get("alt_text"));
        var when = db.queryForList("SELECT fact_key, fact_value FROM key_fact WHERE request_id = ? AND confirmed AND fact_key IN ('When', 'Where')", id);
        for (var f : when) {
            if ("When".equals(f.get("fact_key"))) p.put("eventDate", isoDate((String) f.get("fact_value")));
            if ("Where".equals(f.get("fact_key"))) p.put("eventPlace", f.get("fact_value"));
        }
        return p;
    }

    /** "November 12, 2026" or "2026-11-12" -> "2026-11-12"; anything else -> null. */
    private static String isoDate(String s) {
        for (String f : List.of("yyyy-MM-dd", "MMMM d, yyyy", "MMM d, yyyy")) {
            try { return LocalDate.parse(s.trim(), DateTimeFormatter.ofPattern(f, Locale.US)).toString(); } catch (Exception ignored) { }
        }
        return null;
    }
}
