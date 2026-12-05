package edu.gannon.cis.studio.template;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.document.FileSignature;
import edu.gannon.cis.studio.document.FileStorage;
import edu.gannon.cis.studio.document.VirusScanner;
import edu.gannon.cis.studio.security.AuditLog;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import javax.imageio.ImageIO;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Database side of the template system: loads the rows the generator needs, keeps each request's saved design
 * (template_instance) up to date, checks who may see or change it, and stores photos. The design rules themselves live
 * in TemplateResolver, DesignValidator and DesignRenderer, which know nothing about the database.
 */
@Service
public class TemplateService {
    static final Map<String, String> FORMAT_OF_CHANNEL = Map.of("website", "website_feature", "instagram", "instagram_square");
    static final Set<String> EDITABLE = Set.of("Needs review", "Sent back");
    static final int MAX_UPLOADS_PER_REQUEST = 12;

    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    private final FileStorage storage;
    private final AuditLog audit;
    private final VirusScanner scanner;
    @Value("${studio.clamav.required:false}") private boolean scanRequired;

    public TemplateService(JdbcTemplate db, ObjectMapper mapper, FileStorage storage, AuditLog audit, VirusScanner scanner) {
        this.db = db; this.mapper = mapper; this.storage = storage; this.audit = audit; this.scanner = scanner;
    }

    // ---------------------------------------------------------------- reference data
    /** Formats, source types (with their slots), audience styles and goals: everything the wizard and editor show. */
    public Map<String, Object> options() throws Exception {
        Map<String, Object> out = new LinkedHashMap<>();
        List<Map<String, Object>> formats = new ArrayList<>();
        for (var r : db.queryForList("SELECT code, channel, label, width, height, grid, active FROM channel_format ORDER BY width DESC, code")) {
            Map<String, Object> f = new LinkedHashMap<>(r);
            f.put("grid", json((String) r.get("grid")));
            formats.add(f);
        }
        out.put("formats", formats);
        List<Map<String, Object>> sources = new ArrayList<>();
        for (var r : db.queryForList("SELECT code, label, content_types, slots FROM source_type WHERE active ORDER BY label")) {
            sources.add(J.of("code", r.get("code"), "label", r.get("label"), "contentTypes", jsonList((String) r.get("content_types")), "slots", jsonList((String) r.get("slots"))));
        }
        out.put("sourceTypes", sources);
        List<Map<String, Object>> audiences = new ArrayList<>();
        for (var r : db.queryForList("SELECT code, label, audiences, tokens, family_order, is_default FROM audience_style ORDER BY code")) {
            audiences.add(J.of("code", r.get("code"), "label", r.get("label"), "audiences", jsonList((String) r.get("audiences")),
                "tokens", json((String) r.get("tokens")), "familyOrder", jsonList((String) r.get("family_order")), "isDefault", r.get("is_default")));
        }
        out.put("audienceStyles", audiences);
        List<Map<String, Object>> goals = new ArrayList<>();
        for (var r : db.queryForList("SELECT code, label, goals, cta, emphasis, is_default FROM goal_rule ORDER BY code")) {
            goals.add(J.of("code", r.get("code"), "label", r.get("label"), "goals", jsonList((String) r.get("goals")), "cta", r.get("cta"),
                "emphasis", r.get("emphasis"), "isDefault", r.get("is_default")));
        }
        out.put("goals", goals);
        return out;
    }

    Map<String, Object> format(String code) throws Exception {
        var rows = db.queryForList("SELECT code, channel, label, width, height, grid FROM channel_format WHERE code = ?", code);
        if (rows.isEmpty()) throw ApiException.badRequest("That image format does not exist.");
        Map<String, Object> f = new LinkedHashMap<>(rows.get(0));
        f.put("grid", json((String) f.get("grid")));
        return f;
    }

    Map<String, Object> layoutRow(long id) throws Exception {
        var rows = db.queryForList("SELECT id, department_id, name, format_code, family, photo_count, definition, version, status FROM layout WHERE id = ?", id);
        if (rows.isEmpty()) throw ApiException.notFound("Layout " + id + " was not found.");
        Map<String, Object> l = new LinkedHashMap<>(rows.get(0));
        l.put("definition", json((String) l.get("definition")));
        return l;
    }

    /** The source type a wizard answer ("Event or talk") maps to; unknown types fall back to the research paper slots. */
    Map<String, Object> sourceTypeFor(String contentType) throws Exception {
        Map<String, Object> fallback = null;
        for (var r : db.queryForList("SELECT code, label, content_types, slots FROM source_type WHERE active ORDER BY code")) {
            Map<String, Object> s = J.of("code", r.get("code"), "label", r.get("label"), "contentTypes", jsonList((String) r.get("content_types")), "slots", jsonList((String) r.get("slots")));
            for (Object ct : J.list(s, "contentTypes")) if (contentType != null && contentType.equals(J.str(J.map(ct), "type"))) return s;
            if ("research_paper".equals(r.get("code"))) fallback = s;
        }
        if (fallback == null) throw new ApiException(500, "No source types are set up. Run the database migrations.");
        return fallback;
    }

    Map<String, Object> audienceFor(String audience) throws Exception {
        Map<String, Object> dflt = null;
        for (var r : db.queryForList("SELECT code, audiences, tokens, family_order, is_default FROM audience_style")) {
            Map<String, Object> a = J.of("code", r.get("code"), "audiences", jsonList((String) r.get("audiences")), "tokens", json((String) r.get("tokens")),
                "familyOrder", jsonList((String) r.get("family_order")));
            if (audience != null && J.list(a, "audiences").contains(audience)) return a;
            if (Boolean.TRUE.equals(r.get("is_default")) || dflt == null) dflt = a;
        }
        if (dflt == null) throw new ApiException(500, "No audience styles are set up. Run the database migrations.");
        return dflt;
    }

    Map<String, Object> goalFor(String goal) throws Exception {
        Map<String, Object> dflt = null;
        for (var r : db.queryForList("SELECT code, goals, cta, emphasis, is_default FROM goal_rule")) {
            Map<String, Object> g = J.of("code", r.get("code"), "goals", jsonList((String) r.get("goals")), "cta", r.get("cta"), "emphasis", r.get("emphasis"));
            if (goal != null && J.list(g, "goals").contains(goal)) return g;
            if (Boolean.TRUE.equals(r.get("is_default"))) dflt = g;
        }
        return dflt;
    }

    /** The department's brand kit, or the global one. */
    public Map<String, Object> brandTokens(long departmentId) throws Exception {
        var rows = db.queryForList("SELECT tokens FROM brand_kit WHERE department_id = ? OR department_id IS NULL ORDER BY department_id NULLS LAST LIMIT 1", departmentId);
        if (rows.isEmpty()) throw new ApiException(500, "No brand kit is set up. Run the database migrations.");
        return json((String) rows.get(0).get("tokens"));
    }

    long departmentOf(long userId) {
        Long d = db.query("SELECT department_id FROM app_user WHERE id = ?", rs -> rs.next() ? rs.getLong(1) : null, userId);
        return d == null ? 1 : d;
    }

    // ---------------------------------------------------------------- suggestions for the wizard (step 2)
    /**
     * Up to three generated candidates for this channel, source type, audience, goal and number of photos, one per
     * family, ranked by the layout assignments (most specific match first, then priority). Previews use sample text.
     */
    public List<Map<String, Object>> suggest(Session user, String channel, String contentType, String audience, String goal,
                                             int photoCount, String headline) throws Exception {
        String formatCode = FORMAT_OF_CHANNEL.get(channel == null ? "" : channel);
        if (formatCode == null) throw ApiException.badRequest("Pick Website or Instagram.");
        int n = Math.max(0, Math.min(3, photoCount));
        long dept = departmentOf(user.userId());
        Map<String, Object> st = sourceTypeFor(contentType), aud = audienceFor(audience), g = goalFor(goal);
        var rows = db.queryForList("""
            SELECT l.id, l.name, l.family, l.photo_count, l.version, l.definition, a.priority,
                   (CASE WHEN a.source_type IS NULL THEN 0 ELSE 1 END) + (CASE WHEN a.audience_style IS NULL THEN 0 ELSE 1 END) AS spec
            FROM layout l JOIN layout_assignment a ON a.layout_id = l.id
            WHERE l.status = 'active' AND l.format_code = ? AND l.photo_count = ?
              AND (l.department_id IS NULL OR l.department_id = ?)
              AND (a.source_type IS NULL OR a.source_type = ?) AND (a.audience_style IS NULL OR a.audience_style = ?)
            ORDER BY spec DESC, a.priority, l.id""", formatCode, n, dept, st.get("code"), aud.get("code"));
        Map<String, Object> fmt = format(formatCode);
        Map<String, Object> brand = brandTokens(dept);
        Map<String, String> sample = sampleContent(st, headline);
        Set<String> families = new LinkedHashSet<>();
        Set<Object> seen = new java.util.HashSet<>();
        List<Map<String, Object>> out = new ArrayList<>();
        for (var r : rows) {
            if (!seen.add(r.get("id")) || !families.add((String) r.get("family"))) continue;
            Map<String, Object> layout = J.of("id", ((Number) r.get("id")).longValue(), "version", r.get("version"), "family", r.get("family"),
                "definition", json((String) r.get("definition")));
            Map<String, Object> doc = TemplateResolver.build(new TemplateResolver.Inputs(fmt, layout, st, aud, g, brand, sample, contentType, List.of()));
            out.add(J.of("layoutId", layout.get("id"), "name", r.get("name"), "family", r.get("family"), "photoCount", r.get("photo_count"), "document", doc));
            if (out.size() == 3) break;
        }
        return out;
    }

    /** Readable stand-ins for the picker, before the facts exist: "Saturday, Feb. 6" for a date, the slot's label otherwise. */
    static Map<String, String> sampleContent(Map<String, Object> st, String headline) {
        Map<String, String> c = new HashMap<>();
        c.put("draft:headline", headline == null || headline.isBlank() ? "Your headline goes here" : headline.trim());
        for (Object o : J.list(st, "slots")) {
            Map<String, Object> s = J.map(o);
            String src = J.str(s, "source", "");
            if (!src.startsWith("fact:") && !src.startsWith("draft:") || src.equals("draft:headline")) continue;
            c.put(src, switch (J.str(s, "kind", "text")) {
                case "date" -> "Saturday, Feb. 6";
                case "time" -> "9 a.m. – 9 p.m.";
                case "place" -> "Zurn Science Center";
                case "person" -> "Dr. Jordan Ellis";
                default -> J.str(s, "label", "Detail");
            });
        }
        return c;
    }

    // ---------------------------------------------------------------- one request's design
    record Req(long id, long ownerId, long departmentId, String status, String channel, String contentType, String audience,
               Map<String, Object> answers, Long layoutId) {}

    Req req(long id) throws Exception {
        var rows = db.queryForList("SELECT id, owner_id, department_id, status, channel, content_type, audience, answers, layout_id FROM content_request WHERE id = ?", id);
        if (rows.isEmpty()) throw ApiException.notFound("Request " + id + " was not found.");
        var r = rows.get(0);
        Map<String, Object> answers = r.get("answers") == null ? Map.of() : mapper.readValue((String) r.get("answers"), new TypeReference<Map<String, Object>>() {});
        String audience = (String) r.get("audience");
        if (audience == null) { Object a = answers.get("audience"); audience = a instanceof List<?> l && !l.isEmpty() ? String.valueOf(l.get(0)) : a == null ? null : String.valueOf(a); }
        return new Req(id, ((Number) r.get("owner_id")).longValue(), ((Number) r.get("department_id")).longValue(), (String) r.get("status"),
            (String) r.get("channel"), (String) r.get("content_type"), audience, answers, r.get("layout_id") == null ? null : ((Number) r.get("layout_id")).longValue());
    }

    /** Same rule as RequestService.get: the owner, or an approver/admin of the same department. */
    Req canSee(Session user, long id) throws Exception {
        Req r = req(id);
        boolean staff = "APPROVER".equals(user.role()) || "ADMIN".equals(user.role());
        if (r.ownerId() == user.userId()) return r;
        if (staff && departmentOf(user.userId()) == r.departmentId()) return r;
        throw ApiException.forbidden(staff ? "This request belongs to another department." : "This request belongs to someone else.");
    }

    Req canEdit(Session user, long id) throws Exception {
        Req r = req(id);
        if (r.ownerId() != user.userId()) throw ApiException.forbidden("Only the faculty member who made this request can change its graphic.");
        if (!EDITABLE.contains(r.status())) throw ApiException.conflict("The graphic can only be changed while the post is in review with you (Needs review or Sent back).");
        if (r.layoutId() == null) throw ApiException.conflict("This request uses an older template that can't be edited. Make a new request to use the new templates.");
        return r;
    }

    /** What the generator fills slots from: the latest draft and the confirmed key facts. */
    Map<String, String> content(long requestId) {
        Map<String, String> c = new HashMap<>();
        db.query("SELECT headline, summary FROM draft WHERE request_id = ? ORDER BY version DESC LIMIT 1", rs -> {
            c.put("draft:headline", rs.getString(1)); c.put("draft:summary", rs.getString(2));
        }, requestId);
        db.query("SELECT fact_key, fact_value FROM key_fact WHERE request_id = ? AND confirmed ORDER BY position", rs -> {
            c.putIfAbsent("fact:" + rs.getString(1), rs.getString(2));
        }, requestId);
        if (!c.containsKey("draft:headline")) {
            String h = db.query("SELECT graphic_headline FROM content_request WHERE id = ?", rs -> rs.next() ? rs.getString(1) : null, requestId);
            if (h != null) c.put("draft:headline", h);
        }
        return c;
    }

    /** A freshly generated design for this request and layout (nothing saved). */
    Map<String, Object> fresh(Req r, long layoutId, List<Long> photos) throws Exception {
        Map<String, Object> layout = layoutRow(layoutId);
        String expected = FORMAT_OF_CHANNEL.get(r.channel());
        if (!String.valueOf(layout.get("format_code")).equals(expected)) throw ApiException.badRequest("That layout is not for " + r.channel() + ".");
        Object ld = layout.get("department_id");
        if (ld != null && ((Number) ld).longValue() != r.departmentId()) throw ApiException.forbidden("That layout belongs to another department.");
        Map<String, Object> l = J.of("id", layoutId, "version", layout.get("version"), "family", layout.get("family"), "definition", layout.get("definition"));
        return TemplateResolver.build(new TemplateResolver.Inputs(format(expected), l, sourceTypeFor(r.contentType()), audienceFor(r.audience()),
            goalFor(J.str(r.answers(), "goal")), brandTokens(r.departmentId()), content(r.id()), r.contentType(), photos));
    }

    /** The photos uploaded with the request (step 2 or the editor), registered as image assets, oldest first. */
    List<Long> requestPhotos(Req r) throws Exception {
        for (var d : db.queryForList("SELECT file_path FROM document WHERE request_id = ? AND lower(file_name) ~ '\\.(jpe?g|png)$' ORDER BY id", r.id())) {
            String path = (String) d.get("file_path");
            Integer known = db.queryForObject("SELECT count(*) FROM image_asset WHERE request_id = ? AND file_path = ?", Integer.class, r.id(), path);
            if (known != null && known > 0) continue;
            int[] size = imageSize(Files.readAllBytes(Path.of(path)));
            if (size == null) continue;
            db.update("INSERT INTO image_asset (department_id, kind, owner_id, request_id, file_path, width, height) VALUES (?, 'upload', ?, ?, ?, ?, ?)",
                r.departmentId(), r.ownerId(), r.id(), path, size[0], size[1]);
        }
        return db.queryForList("SELECT id FROM image_asset WHERE request_id = ? AND kind = 'upload' AND status <> 'retired' ORDER BY id", Long.class, r.id());
    }

    /**
     * Creates the request's saved design the first time it is needed, and afterwards refreshes any text the faculty member
     * has not edited (the draft headline can change when they edit the article). Returns null for old-template requests.
     */
    public Map<String, Object> ensureInstance(long requestId, String by) throws Exception {
        Req r = req(requestId);
        if (r.layoutId() == null) return null;
        var rows = db.queryForList("SELECT document FROM template_instance WHERE request_id = ?", requestId);
        if (rows.isEmpty()) {
            Map<String, Object> doc = fresh(r, r.layoutId(), requestPhotos(r));
            store(r, doc, by == null ? "system" : by);
            return doc;
        }
        Map<String, Object> doc = json((String) rows.get(0).get("document"));
        long layoutId = ((Number) doc.getOrDefault("layoutId", r.layoutId())).longValue();
        Map<String, Object> current;
        try { current = fresh(r, layoutId, TemplateResolver.photoAssets(doc)); }
        catch (ApiException e) { return doc; }   // the layout was retired or moved: keep the snapshot as it is
        if (TemplateResolver.refresh(doc, current)) store(r, doc, by == null ? "system" : by);
        return doc;
    }

    private List<Map<String, Object>> store(Req r, Map<String, Object> doc, String by) throws Exception {
        List<Map<String, Object>> checks = DesignValidator.checks(doc, DesignRenderer.measure(doc));
        long layoutId = ((Number) doc.get("layoutId")).longValue();
        int version = J.integer(doc, "layoutVersion", 1);
        String json = mapper.writeValueAsString(doc), checksJson = mapper.writeValueAsString(checks);
        int n = db.update("UPDATE template_instance SET layout_id = ?, layout_version = ?, document = ?, checks = ?, updated_by = ?, updated_at = now() WHERE request_id = ?",
            layoutId, version, json, checksJson, by, r.id());
        if (n == 0) db.update("INSERT INTO template_instance (request_id, layout_id, layout_version, document, checks, updated_by) VALUES (?, ?, ?, ?, ?, ?)",
            r.id(), layoutId, version, json, checksJson, by);
        db.update("UPDATE content_request SET layout_id = ? WHERE id = ?", layoutId, r.id());
        return checks;
    }

    private Map<String, Object> view(Req r, Map<String, Object> doc, List<Map<String, Object>> checks, boolean saved) throws Exception {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("requestId", r.id());
        out.put("document", doc);
        out.put("checks", checks);
        out.put("blocked", DesignValidator.blocked(checks));
        out.put("saved", saved);
        out.put("editable", EDITABLE.contains(r.status()));
        out.put("slots", J.list(sourceTypeFor(r.contentType()), "slots"));
        out.put("photos", db.queryForList("SELECT id, width, height FROM image_asset WHERE request_id = ? AND kind = 'upload' AND status <> 'retired' ORDER BY id", r.id()));
        return out;
    }

    public Map<String, Object> getDesign(Session user, long id, boolean reset) throws Exception {
        Req r = canSee(user, id);
        if (r.layoutId() == null) throw ApiException.notFound("This request uses an older template. Its graphic is the PNG on the server.");
        Map<String, Object> doc = ensureInstance(id, user.email());
        if (reset) {
            Map<String, Object> f = fresh(r, ((Number) doc.get("layoutId")).longValue(), TemplateResolver.photoAssets(doc));
            return view(r, f, DesignValidator.checks(f, DesignRenderer.measure(f)), false);
        }
        String checks = db.queryForObject("SELECT checks FROM template_instance WHERE request_id = ?", String.class, id);
        return view(r, doc, jsonMaps(checks), true);
    }

    /** "Add photo" / "Remove photo" / another family: the same design on a sibling layout, not saved until the faculty member saves. */
    public Map<String, Object> variant(Session user, long id, int photoCount, String family) throws Exception {
        Req r = canEdit(user, id);
        Map<String, Object> doc = ensureInstance(id, user.email());
        String fam = family == null || family.isBlank() ? J.str(doc, "family") : family;
        int n = Math.max(0, Math.min(3, photoCount));
        var ids = db.queryForList("SELECT id FROM layout WHERE status = 'active' AND format_code = ? AND family = ? AND photo_count = ? " +
            "AND (department_id IS NULL OR department_id = ?) ORDER BY department_id NULLS LAST, id LIMIT 1",
            Long.class, FORMAT_OF_CHANNEL.get(r.channel()), fam, n, r.departmentId());
        if (ids.isEmpty()) throw ApiException.notFound("There is no " + fam + " layout with " + n + " photo" + (n == 1 ? "" : "s") + " yet. Ask the Admin to add one.");
        List<Long> photos = new ArrayList<>(TemplateResolver.photoAssets(doc));
        for (Long p : requestPhotos(r)) if (!photos.contains(p)) photos.add(p);   // bring back a photo the design dropped
        Map<String, Object> f = TemplateResolver.carryOver(fresh(r, ids.get(0), photos), doc);
        return view(r, f, DesignValidator.checks(f, DesignRenderer.measure(f)), false);
    }

    /** Saves the faculty member's edits. Only what they may change is taken from the request (see TemplateResolver.applyEdits). */
    public Map<String, Object> save(Session user, long id, Map<String, Object> edited) throws Exception {
        Req r = canEdit(user, id);
        if (edited == null || !(edited.get("layoutId") instanceof Number lid)) throw ApiException.badRequest("Send the design with its layoutId.");
        Map<String, Object> layout = layoutRow(lid.longValue());
        boolean current = r.layoutId().equals(lid.longValue());
        if (!"active".equals(layout.get("status")) && !current) throw ApiException.badRequest("That layout has been retired. Pick another one.");
        Map<String, Object> base = fresh(r, lid.longValue(), List.of());
        Map<String, Object> doc;
        try {
            doc = TemplateResolver.applyEdits(base, edited, assetId -> photoAllowed(r, assetId));
        } catch (TemplateResolver.EditRejected e) {
            throw ApiException.badRequest(e.getMessage());
        }
        List<Map<String, Object>> checks = store(r, doc, user.email());
        audit.log(user.email(), "DESIGN_SAVED", "request " + id + ", layout " + lid + (DesignValidator.blocked(checks) ? ", has blocking issues" : ""));
        return view(r, doc, checks, true);
    }

    boolean photoAllowed(Req r, long assetId) {
        Integer n = db.queryForObject("SELECT count(*) FROM image_asset WHERE id = ? AND status = 'approved' AND " +
            "((kind = 'upload' AND request_id = ?) OR (kind = 'library' AND (department_id IS NULL OR department_id = ?)))", Integer.class, assetId, r.id(), r.departmentId());
        return n != null && n > 0;
    }

    /** A new photo for this request's graphic: the same checks as every other upload (type, size, real file, virus scan). */
    public Map<String, Object> addPhoto(Session user, long id, MultipartFile file) throws Exception {
        Req r = canEdit(user, id);
        if (file == null || file.isEmpty()) throw ApiException.badRequest("Choose a JPG or PNG photo.");
        String name = file.getOriginalFilename() == null ? "photo.jpg" : file.getOriginalFilename();
        String ext = name.contains(".") ? name.substring(name.lastIndexOf('.') + 1).toLowerCase(Locale.ROOT) : "";
        if (!Set.of("jpg", "jpeg", "png").contains(ext)) throw ApiException.badRequest("Use a JPG or PNG photo.");
        if (file.getSize() > 20L * 1024 * 1024) throw ApiException.badRequest("The photo is larger than 20 MB.");
        byte[] bytes = file.getBytes();
        if (!FileSignature.matches(ext, bytes)) throw ApiException.badRequest(name + " does not look like a real ." + ext + " file.");
        var scan = scanner.scan(bytes);
        if (scan.status() == VirusScanner.Status.INFECTED) {
            audit.log(user.email(), "UPLOAD_BLOCKED", name + ": " + scan.detail());
            throw ApiException.badRequest(name + " was blocked by the virus scanner (" + scan.detail() + ").");
        }
        if (scan.status() == VirusScanner.Status.UNAVAILABLE && scanRequired) throw new ApiException(503, "The virus scanner is not running, so uploads are paused. " + scan.detail());
        int[] size = imageSize(bytes);
        if (size == null) throw ApiException.badRequest("That photo could not be read. Try exporting it as JPG.");
        Integer count = db.queryForObject("SELECT count(*) FROM image_asset WHERE request_id = ? AND kind = 'upload'", Integer.class, id);
        if (count != null && count >= MAX_UPLOADS_PER_REQUEST) throw ApiException.badRequest("This request already has " + MAX_UPLOADS_PER_REQUEST + " photos. Reuse one of them.");
        Path path = storage.save(id, "graphic-" + System.currentTimeMillis() + "-" + name, bytes);
        Long assetId = db.queryForObject("INSERT INTO image_asset (department_id, kind, owner_id, request_id, file_path, width, height) VALUES (?, 'upload', ?, ?, ?, ?, ?) RETURNING id",
            Long.class, r.departmentId(), user.userId(), id, path.toString(), size[0], size[1]);
        audit.log(user.email(), "PHOTO_ADDED", "request " + id + ", asset " + assetId + ", " + (scan.status() == VirusScanner.Status.CLEAN ? "scanned clean" : "not scanned"));
        return J.of("id", assetId, "width", size[0], "height", size[1]);
    }

    /** Streams a photo or logo to someone allowed to see it. */
    public byte[] assetBytes(Session user, long assetId) throws Exception {
        var rows = db.queryForList("SELECT kind, request_id, department_id, file_path, status FROM image_asset WHERE id = ?", assetId);
        if (rows.isEmpty()) throw ApiException.notFound("That image was not found.");
        var a = rows.get(0);
        if ("upload".equals(a.get("kind"))) {
            if (a.get("request_id") == null) throw ApiException.notFound("That image was not found.");
            canSee(user, ((Number) a.get("request_id")).longValue());
        } else {
            Object d = a.get("department_id");
            if (d != null && ((Number) d).longValue() != departmentOf(user.userId())) throw ApiException.forbidden("That image belongs to another department.");
        }
        return Files.readAllBytes(Path.of((String) a.get("file_path")));
    }

    // ---------------------------------------------------------------- what the rest of the app asks
    /** The server-rendered PNG of a request's design (null when the request uses an old template). */
    public byte[] renderPng(long requestId) throws Exception {
        Map<String, Object> doc = ensureInstance(requestId, null);
        if (doc == null) return null;
        return DesignRenderer.render(doc, images()).png();
    }

    public boolean usesDesign(long requestId) {
        Long l = db.query("SELECT layout_id FROM content_request WHERE id = ?", rs -> rs.next() ? (Long) rs.getObject(1, Long.class) : null, requestId);
        return l != null;
    }

    /** True when the saved design has a blocking issue (stops Submit and Approve, like a red sentence). */
    public boolean blocked(long requestId) throws Exception {
        String checks = db.query("SELECT checks FROM template_instance WHERE request_id = ?", rs -> rs.next() ? rs.getString(1) : null, requestId);
        return checks != null && DesignValidator.blocked(jsonMaps(checks));
    }

    public List<Map<String, Object>> checksFor(long requestId) throws Exception {
        String checks = db.query("SELECT checks FROM template_instance WHERE request_id = ?", rs -> rs.next() ? rs.getString(1) : null, requestId);
        return checks == null ? List.of() : jsonMaps(checks);
    }

    /** SHA-256 of the saved design, so a graphic change after approval needs approval again (null without a design). */
    public String documentHash(long requestId) throws Exception {
        String doc = db.query("SELECT document FROM template_instance WHERE request_id = ?", rs -> rs.next() ? rs.getString(1) : null, requestId);
        if (doc == null) return null;
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(doc.getBytes(StandardCharsets.UTF_8)));
    }

    DesignRenderer.Images images() {
        Map<Long, BufferedImage> cache = new HashMap<>();
        return new DesignRenderer.Images() {
            public BufferedImage photo(long assetId) {
                return cache.computeIfAbsent(assetId, id -> {
                    try {
                        String p = db.query("SELECT file_path FROM image_asset WHERE id = ?", rs -> rs.next() ? rs.getString(1) : null, id);
                        return p == null ? null : ImageIO.read(Path.of(p).toFile());
                    } catch (Exception e) { return null; }
                });
            }
            public BufferedImage logo(String ref) {
                if (ref == null || !ref.startsWith("asset:")) return null;
                try { return photo(Long.parseLong(ref.substring(6))); } catch (NumberFormatException e) { return null; }
            }
        };
    }

    // ---------------------------------------------------------------- JSON helpers
    Map<String, Object> json(String s) throws Exception {
        return s == null ? new LinkedHashMap<>() : mapper.readValue(s, new TypeReference<LinkedHashMap<String, Object>>() {});
    }

    List<Object> jsonList(String s) throws Exception {
        return s == null ? new ArrayList<>() : mapper.readValue(s, new TypeReference<ArrayList<Object>>() {});
    }

    List<Map<String, Object>> jsonMaps(String s) throws Exception {
        return s == null ? new ArrayList<>() : mapper.readValue(s, new TypeReference<ArrayList<Map<String, Object>>>() {});
    }

    static int[] imageSize(byte[] bytes) {
        try {
            BufferedImage img = ImageIO.read(new ByteArrayInputStream(bytes));
            return img == null ? null : new int[] {img.getWidth(), img.getHeight()};
        } catch (Exception e) { return null; }
    }
}
