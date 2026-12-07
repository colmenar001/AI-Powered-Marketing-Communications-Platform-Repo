package edu.gannon.cis.studio.graphics;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.request.RequestService;
import edu.gannon.cis.studio.template.TemplateService;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Locale;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.RestController;

/** Signed-in staff download the PNG graphic of a request they may see (access is checked by RequestService.get). */
@RestController
public class GraphicController {
    private final JdbcTemplate db;
    private final RequestService requests;
    private final GraphicRenderer renderer;
    private final TemplateService templates;

    public GraphicController(JdbcTemplate db, RequestService requests, GraphicRenderer renderer, TemplateService templates) {
        this.db = db; this.requests = requests; this.renderer = renderer; this.templates = templates;
    }

    @GetMapping("/api/requests/{id}/graphic.png")
    public ResponseEntity<byte[]> graphic(@AuthenticationPrincipal Session user, @PathVariable long id) throws Exception {
        requests.get(user, id);   // throws 403/404 when this user may not see the request
        return png(render(id), "request-" + id + "-graphic.png");
    }

    /**
     * Also used by the public news API for published posts. Requests made with the template system (FR-3) render their
     * saved design; older requests keep using their graphic_template row.
     */
    public byte[] render(long requestId) throws Exception {
        if (templates.usesDesign(requestId)) {
            byte[] png = templates.renderPng(requestId);
            if (png != null) return png;
        }
        var rows = db.queryForList("""
            SELECT t.name, t.width, t.height, t.layout, t.bg_color, t.accent_color, t.text_color, t.footer_text, t.photo_shape,
                   coalesce(nullif(r.graphic_headline, ''), (SELECT headline FROM draft WHERE request_id = r.id ORDER BY version DESC LIMIT 1), '') AS headline
            FROM content_request r JOIN graphic_template t ON t.id = r.template WHERE r.id = ?""", requestId);
        if (rows.isEmpty()) throw ApiException.notFound("Request not found.");
        var r = rows.get(0);
        byte[] photo = null;
        var photos = db.queryForList("SELECT file_path FROM document WHERE request_id = ? AND lower(file_name) ~ '\\.(jpe?g|png)$' ORDER BY id LIMIT 1", String.class, requestId);
        if (!photos.isEmpty()) photo = Files.readAllBytes(Path.of(photos.get(0)));
        return renderer.render(TemplateSpec.fromRow(r), (String) r.get("headline"), photo);
    }

    public static ResponseEntity<byte[]> png(byte[] bytes, String name) {
        return ResponseEntity.ok().contentType(MediaType.IMAGE_PNG)
            .header("Content-Disposition", "inline; filename=\"" + name.toLowerCase(Locale.ROOT) + "\"")
            .header("Cache-Control", "no-store").body(bytes);
    }
}
