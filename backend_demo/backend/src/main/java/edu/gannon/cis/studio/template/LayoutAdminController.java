package edu.gannon.cis.studio.template;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.document.FileSignature;
import edu.gannon.cis.studio.document.FileStorage;
import edu.gannon.cis.studio.security.AuditLog;
import java.nio.file.Path;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import org.springframework.http.MediaType;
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
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * What the Admin maintains for templates: layouts (edit, duplicate, retire), where each layout applies, and the
 * department brand kit. ADMIN only (checked here and again in SecurityConfig). An Admin edits global rows and their own
 * department's rows, never another department's. Layouts are retired, never deleted, so old posts keep their design.
 */
@RestController
@RequestMapping("/api")
public class LayoutAdminController {
    public record LayoutBody(String name, String formatCode, Map<String, Object> definition, String status) {}
    public record AssignmentBody(String sourceType, String audienceStyle, Integer priority) {}
    public record BrandKitBody(Map<String, String> colors, String departmentName) {}

    private static final Set<String> COLOR_KEYS = Set.of("primary", "accent", "ink", "paper", "onPrimary", "onDark", "onDarkMuted", "onPrimaryMuted", "inkMuted");

    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    private final TemplateService templates;
    private final AuditLog audit;
    private final FileStorage storage;

    public LayoutAdminController(JdbcTemplate db, ObjectMapper mapper, TemplateService templates, AuditLog audit, FileStorage storage) {
        this.db = db; this.mapper = mapper; this.templates = templates; this.audit = audit; this.storage = storage;
    }

    static void requireAdmin(Session user) {
        if (user == null || !"ADMIN".equals(user.role())) throw ApiException.forbidden("Only an Admin can change templates.");
    }

    // ---------------------------------------------------------------- layouts
    @GetMapping("/layouts")
    public List<Map<String, Object>> layouts(@AuthenticationPrincipal Session user, @RequestParam(defaultValue = "false") boolean all) throws Exception {
        boolean includeRetired = all && "ADMIN".equals(user.role());
        long dept = templates.departmentOf(user.userId());
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : db.queryForList("SELECT id, department_id, name, format_code, family, photo_count, definition, version, status FROM layout " +
                "WHERE (department_id IS NULL OR department_id = ?) " + (includeRetired ? "" : "AND status = 'active' ") + "ORDER BY format_code DESC, family, photo_count, id", dept)) {
            out.add(row(r));
        }
        return out;
    }

    private Map<String, Object> row(Map<String, Object> r) throws Exception {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.get("id")); m.put("departmentId", r.get("department_id")); m.put("name", r.get("name"));
        m.put("formatCode", r.get("format_code")); m.put("family", r.get("family")); m.put("photoCount", r.get("photo_count"));
        m.put("definition", templates.json((String) r.get("definition"))); m.put("version", r.get("version")); m.put("status", r.get("status"));
        m.put("assignments", db.queryForList("SELECT source_type AS \"sourceType\", audience_style AS \"audienceStyle\", priority FROM layout_assignment WHERE layout_id = ? ORDER BY priority, id", r.get("id")));
        return m;
    }

    private Map<String, Object> editable(Session user, long id) throws Exception {
        requireAdmin(user);
        Map<String, Object> l = templates.layoutRow(id);
        Object d = l.get("department_id");
        if (d != null && ((Number) d).longValue() != templates.departmentOf(user.userId())) throw ApiException.forbidden("That layout belongs to another department.");
        return l;
    }

    private void validate(Session user, String formatCode, Map<String, Object> def) throws Exception {
        if (def == null) throw ApiException.badRequest("Send the layout definition.");
        Map<String, Object> fmt = templates.format(formatCode);
        List<String> errors = DesignValidator.validateDefinition(def, J.map(fmt, "grid"), templates.brandTokens(templates.departmentOf(user.userId())));
        if (!errors.isEmpty()) throw ApiException.badRequest(String.join(" ", errors.subList(0, Math.min(4, errors.size()))));
    }

    /** A new layout (the dashboard's Duplicate button sends a copy of an existing one). It belongs to the Admin's department. */
    @PostMapping("/layouts")
    public Map<String, Object> add(@AuthenticationPrincipal Session user, @RequestBody LayoutBody b) throws Exception {
        requireAdmin(user);
        String name = b.name() == null ? "" : b.name().trim();
        if (name.isEmpty() || name.length() > 80) throw ApiException.badRequest("Give the layout a name (up to 80 characters).");
        validate(user, b.formatCode(), b.definition());
        Long id = db.queryForObject("INSERT INTO layout (department_id, name, format_code, family, photo_count, definition, status, created_by) " +
                "VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id", Long.class, templates.departmentOf(user.userId()), name, b.formatCode(),
            J.str(b.definition(), "family", "custom"), J.integer(b.definition(), "photoCount", 0), mapper.writeValueAsString(b.definition()),
            "draft".equals(b.status()) ? "draft" : "active", user.userId());
        db.update("INSERT INTO layout_assignment (layout_id, source_type, audience_style, priority) VALUES (?, NULL, NULL, 100)", id);
        audit.log(user.email(), "LAYOUT_ADDED", id + " " + name);
        return row(db.queryForMap("SELECT * FROM layout WHERE id = ?", id));
    }

    /** Edit a layout's name, definition or status. A definition change bumps the version; saved designs keep their snapshot. */
    @PutMapping("/layouts/{id}")
    public Map<String, Object> update(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody LayoutBody b) throws Exception {
        Map<String, Object> l = editable(user, id);
        if (b.name() != null) {
            String name = b.name().trim();
            if (name.isEmpty() || name.length() > 80) throw ApiException.badRequest("Give the layout a name (up to 80 characters).");
            db.update("UPDATE layout SET name = ?, updated_at = now() WHERE id = ?", name, id);
        }
        if (b.definition() != null) {
            validate(user, (String) l.get("format_code"), b.definition());
            if (J.integer(b.definition(), "photoCount", -1) != ((Number) l.get("photo_count")).intValue())
                throw ApiException.badRequest("Keep the same number of photos. To change it, duplicate the layout instead.");
            db.update("UPDATE layout SET definition = ?, family = ?, version = version + 1, updated_at = now() WHERE id = ?",
                mapper.writeValueAsString(b.definition()), J.str(b.definition(), "family", (String) l.get("family")), id);
        }
        if (b.status() != null) {
            if (!Set.of("draft", "active", "retired").contains(b.status())) throw ApiException.badRequest("Status is draft, active or retired.");
            db.update("UPDATE layout SET status = ?, updated_at = now() WHERE id = ?", b.status(), id);
        }
        audit.log(user.email(), "LAYOUT_UPDATED", String.valueOf(id));
        return row(db.queryForMap("SELECT * FROM layout WHERE id = ?", id));
    }

    @DeleteMapping("/layouts/{id}")
    public Map<String, Object> retire(@AuthenticationPrincipal Session user, @PathVariable long id) throws Exception {
        editable(user, id);
        db.update("UPDATE layout SET status = 'retired', updated_at = now() WHERE id = ?", id);
        audit.log(user.email(), "LAYOUT_RETIRED", String.valueOf(id));
        return row(db.queryForMap("SELECT * FROM layout WHERE id = ?", id));
    }

    /** Replaces where a layout applies: [{sourceType or null = any, audienceStyle or null = any, priority}]. Lower priority shows first. */
    @PutMapping("/layouts/{id}/assignments")
    public Map<String, Object> assign(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody List<AssignmentBody> rows) throws Exception {
        editable(user, id);
        if (rows == null || rows.isEmpty()) throw ApiException.badRequest("A layout needs at least one assignment (use any source type and any audience).");
        Set<String> sources = Set.copyOf(db.queryForList("SELECT code FROM source_type", String.class));
        Set<String> audiences = Set.copyOf(db.queryForList("SELECT code FROM audience_style", String.class));
        Set<String> seen = new java.util.HashSet<>();
        for (AssignmentBody a : rows) {
            if (a.sourceType() != null && !sources.contains(a.sourceType())) throw ApiException.badRequest("Unknown source type " + a.sourceType() + ".");
            if (a.audienceStyle() != null && !audiences.contains(a.audienceStyle())) throw ApiException.badRequest("Unknown audience style " + a.audienceStyle() + ".");
            int p = a.priority() == null ? 100 : a.priority();
            if (p < 0 || p > 1000) throw ApiException.badRequest("Priority is a number from 0 to 1000.");
            if (!seen.add(a.sourceType() + "|" + a.audienceStyle())) throw ApiException.badRequest("Each source type and audience pair can appear once.");
        }
        db.update("DELETE FROM layout_assignment WHERE layout_id = ?", id);
        for (AssignmentBody a : rows)
            db.update("INSERT INTO layout_assignment (layout_id, source_type, audience_style, priority) VALUES (?, ?, ?, ?)", id, a.sourceType(), a.audienceStyle(), a.priority() == null ? 100 : a.priority());
        audit.log(user.email(), "LAYOUT_ASSIGNED", id + ", " + rows.size() + " rule(s)");
        return row(db.queryForMap("SELECT * FROM layout WHERE id = ?", id));
    }

    // ---------------------------------------------------------------- brand kit
    @GetMapping("/brand-kit")
    public Map<String, Object> brandKit(@AuthenticationPrincipal Session user) throws Exception {
        long dept = templates.departmentOf(user.userId());
        Integer own = db.queryForObject("SELECT count(*) FROM brand_kit WHERE department_id = ?", Integer.class, dept);
        return J.of("departmentId", dept, "inherited", own == null || own == 0, "tokens", templates.brandTokens(dept));
    }

    /**
     * Updates the department's colors and name. The main text/background pairs must pass WCAG AA, so no design made from
     * the kit can start out unreadable. Saved designs keep their own copy of the old colors.
     */
    @PutMapping("/brand-kit")
    public Map<String, Object> saveBrandKit(@AuthenticationPrincipal Session user, @RequestBody BrandKitBody b) throws Exception {
        requireAdmin(user);
        long dept = templates.departmentOf(user.userId());
        Map<String, Object> tokens = templates.brandTokens(dept);
        Map<String, Object> colors = J.map(tokens, "colors");
        if (b.colors() != null) {
            for (var e : b.colors().entrySet()) {
                if (!COLOR_KEYS.contains(e.getKey())) throw ApiException.badRequest("Unknown color " + e.getKey() + ".");
                if (e.getValue() == null || !e.getValue().matches("#[0-9a-fA-F]{6}")) throw ApiException.badRequest("Colors must look like #97002E.");
                colors.put(e.getKey(), e.getValue().toUpperCase(java.util.Locale.ROOT));
            }
        }
        List<String> problems = new ArrayList<>();
        pair(problems, colors, "onPrimary", "primary", 4.5, "White text on the primary color");
        pair(problems, colors, "accent", "primary", 4.5, "Accent labels on the primary color");
        pair(problems, colors, "primary", "paper", 4.5, "Primary text on the paper color");
        pair(problems, colors, "ink", "paper", 4.5, "Body text on the paper color");
        pair(problems, colors, "onDark", "ink", 4.5, "White text on the dark color");
        pair(problems, colors, "accent", "ink", 4.5, "Accent text on the dark color");
        pair(problems, colors, "onPrimaryMuted", "primary", 4.5, "Muted text on the primary color");
        pair(problems, colors, "inkMuted", "paper", 4.5, "Muted text on the paper color");
        if (!problems.isEmpty()) throw ApiException.badRequest(String.join(" ", problems));
        tokens.put("colors", colors);
        if (b.departmentName() != null) {
            String n = b.departmentName().trim();
            if (n.isEmpty() || n.length() > 60) throw ApiException.badRequest("The department name on graphics is 1 to 60 characters.");
            tokens.put("departmentName", n);
        }
        upsert(dept, tokens, user.userId());
        audit.log(user.email(), "BRAND_KIT_UPDATED", "department " + dept);
        return brandKit(user);
    }

    private static void pair(List<String> problems, Map<String, Object> colors, String fg, String bg, double need, String label) {
        double r = Contrast.ratio(J.str(colors, fg), J.str(colors, bg));
        if (r + 1e-9 < need) problems.add(String.format("%s is %.1f:1 and needs %.1f:1.", label, r, need));
    }

    private void upsert(long dept, Map<String, Object> tokens, long userId) throws Exception {
        String json = mapper.writeValueAsString(tokens);
        int n = db.update("UPDATE brand_kit SET tokens = ?, updated_by = ?, updated_at = now() WHERE department_id = ?", json, userId, dept);
        if (n == 0) db.update("INSERT INTO brand_kit (department_id, tokens, updated_by) VALUES (?, ?, ?)", dept, json, userId);
    }

    /** A PNG logo for dark (onDark) or light (onLight) backgrounds. Logos are always locked on every design. */
    @PostMapping(value = "/brand-kit/logo", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> logo(@AuthenticationPrincipal Session user, @RequestParam String variant, @RequestPart("file") MultipartFile file) throws Exception {
        requireAdmin(user);
        if (!Set.of("onDark", "onLight").contains(variant)) throw ApiException.badRequest("Choose the logo for dark or light backgrounds.");
        byte[] bytes = file.getBytes();
        if (file.getSize() > 2L * 1024 * 1024) throw ApiException.badRequest("Keep the logo under 2 MB.");
        if (!FileSignature.matches("png", bytes)) throw ApiException.badRequest("Upload the logo as a PNG (transparent background works best).");
        int[] size = TemplateService.imageSize(bytes);
        if (size == null) throw ApiException.badRequest("That PNG could not be read.");
        long dept = templates.departmentOf(user.userId());
        Path path = storage.save(0, "logo-" + dept + "-" + variant + "-" + System.currentTimeMillis() + ".png", bytes);
        Long id = db.queryForObject("INSERT INTO image_asset (department_id, kind, owner_id, file_path, width, height, approved_by) VALUES (?, 'logo', ?, ?, ?, ?, ?) RETURNING id",
            Long.class, dept, user.userId(), path.toString(), size[0], size[1], user.userId());
        Map<String, Object> tokens = templates.brandTokens(dept);
        Map<String, Object> logos = J.map(tokens, "logos");
        logos.put(variant, "asset:" + id);
        tokens.put("logos", logos);
        upsert(dept, tokens, user.userId());
        audit.log(user.email(), "LOGO_UPDATED", variant + ", asset " + id);
        return brandKit(user);
    }
}
