package edu.gannon.cis.studio.publicapi;

import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.graphics.GraphicController;
import org.springframework.beans.factory.annotation.Value;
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
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Read-only API for the public CIS News website. No sign-in, GET only,
 * and it returns ONLY posts that were approved and whose publish date has come.
 */
@RestController
@RequestMapping("/api/public")
public class PublicNewsController {
    private static final String PUBLISHED = """
        SELECT r.id, r.content_type, r.template, r.graphic_headline, r.publish_on, r.audience,
               (SELECT name FROM graphic_template WHERE id = r.template) AS template_name,
               (SELECT code FROM department WHERE id = r.department_id) AS department_code,
               r.club_id, (SELECT name FROM club WHERE id = r.club_id) AS club_name,
               d.headline, d.summary, d.body, d.cta, d.alt_text
        FROM content_request r
        JOIN draft d ON d.request_id = r.id AND d.version = (SELECT max(version) FROM draft WHERE request_id = r.id)
        WHERE r.channel = 'website' AND r.status IN ('Published', 'Scheduled') AND r.publish_on <= current_date
        """;

    private final JdbcTemplate db;

    private final GraphicController graphics;
    private final String publicUrl;

    public PublicNewsController(JdbcTemplate db, GraphicController graphics,
                                @Value("${studio.public-url:http://localhost:5174}") String publicUrl) {
        this.db = db; this.graphics = graphics; this.publicUrl = publicUrl;
    }

    /** RSS 2.0 feed of published posts, for readers and feed apps. Same rule as the news list: approved and date reached. */
    @GetMapping(value = "/rss.xml", produces = "application/rss+xml;charset=UTF-8")
    public String rss(@RequestParam(required = false) String department) {
        StringBuilder x = new StringBuilder("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\"><channel>\n");
        x.append("<title>CIS News - Gannon University</title><link>").append(esc(publicUrl)).append("</link>")
         .append("<description>News, research, events and student projects from Computer and Information Science.</description><language>en-us</language>\n");
        for (Map<String, Object> p : news(department)) {
            x.append("<item><title>").append(esc((String) p.get("headline"))).append("</title><link>")
             .append(esc(publicUrl + "/news/" + p.get("slug"))).append("</link><guid isPermaLink=\"false\">cis-news-").append(p.get("id")).append("</guid>")
             .append("<pubDate>").append(java.time.LocalDate.parse((String) p.get("publishedOn")).atStartOfDay(java.time.ZoneOffset.UTC)
                 .format(DateTimeFormatter.RFC_1123_DATE_TIME)).append("</pubDate><description>")
             .append(esc((String) p.get("summary"))).append("</description></item>\n");
        }
        return x.append("</channel></rss>").toString();
    }

    @GetMapping("/news/{slug}/graphic.png")
    public org.springframework.http.ResponseEntity<byte[]> graphic(@PathVariable String slug) throws Exception {
        Map<String, Object> p = one(slug);   // 404 unless the post is published
        return GraphicController.png(graphics.render(((Number) p.get("id")).longValue()), "news-" + p.get("id") + ".png");
    }

    private static String esc(String s) {
        return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    /** Optional ?department=CIS shows one department's news. Without it, every department's published posts are returned. */
    @GetMapping("/news")
    public List<Map<String, Object>> news(@RequestParam(required = false) String department) {
        if (department == null || department.isBlank())
            return db.queryForList(PUBLISHED + " ORDER BY r.publish_on DESC, r.id DESC").stream().map(this::post).toList();
        return db.queryForList(PUBLISHED + " AND r.department_id = (SELECT id FROM department WHERE code = ?) ORDER BY r.publish_on DESC, r.id DESC",
            department.trim().toUpperCase(Locale.ROOT)).stream().map(this::post).toList();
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
        p.put("templateName", r.get("template_name"));
        p.put("department", r.get("department_code"));
        p.put("audience", r.get("audience"));
        p.put("clubId", r.get("club_id"));
        p.put("clubName", r.get("club_name"));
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
