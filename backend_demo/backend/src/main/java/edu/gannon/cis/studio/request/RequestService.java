package edu.gannon.cis.studio.request;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.ai.ClaudeClient;
import edu.gannon.cis.studio.ai.Hashtags;
import edu.gannon.cis.studio.ai.ClaudeRateLimiter;
import edu.gannon.cis.studio.ai.Prompts;
import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.common.Trace;
import edu.gannon.cis.studio.document.FileStorage;
import edu.gannon.cis.studio.document.FileSignature;
import edu.gannon.cis.studio.document.VirusScanner;
import edu.gannon.cis.studio.notify.NotificationService;
import edu.gannon.cis.studio.document.OfficeTextReader;
import edu.gannon.cis.studio.document.PdfReader;
import edu.gannon.cis.studio.factcheck.FactChecker;
import edu.gannon.cis.studio.security.AuditLog;
import edu.gannon.cis.studio.security.Redactor;
import edu.gannon.cis.studio.template.TemplateService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDate;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * The request workflow from the Final System Design (Figure 2), for the Website channel:
 * upload -> confirm facts -> create draft -> review/edit -> submit -> approve -> publish.
 * Each method records a Trace so the dashboard can show which technology did what.
 */
@Service
public class RequestService {
    /** layoutId: the generated layout picked in step 2 (template system). template: the older graphic_template id. */
    public record Meta(Map<String, Object> answers, List<String> channels, Integer template, String headline, Long layoutId) {}
    public record FactIn(String key, String value, Boolean confirmed, String source) {}
    public record ArticleIn(String headline, String summary, String body, String cta, String altText) {}

    private static final Set<String> READABLE = Set.of("pdf", "docx", "doc", "pptx", "txt");
    private static final Set<String> PICTURES = Set.of("jpg", "jpeg", "png");
    private static final Set<String> ALLOWED = Set.of("pdf", "docx", "doc", "pptx", "txt", "jpg", "jpeg", "png");
    private static final List<String[]> FACT_FIELDS = List.of(
        new String[]{"title", "Title"}, new String[]{"authors", "Authors"}, new String[]{"published", "Published"},
        new String[]{"mainFinding", "Main finding"}, new String[]{"link", "Link"},
        new String[]{"eventDate", "When"}, new String[]{"eventPlace", "Where"}, new String[]{"details", "Details"},
        new String[]{"eligibility", "Who can apply"}, new String[]{"howToApply", "How to apply"}, new String[]{"deadline", "Deadline"});
    private static final String CONTACT = "Contact email";
    private static final String CONTACT_TOKEN = "{{CONTACT_EMAIL}}";

    private final JdbcTemplate db;
    private final ObjectMapper mapper;
    private final FileStorage storage;
    private final PdfReader pdf;
    private final OfficeTextReader office;
    private final Redactor redactor;
    private final ClaudeClient claude;
    private final ClaudeRateLimiter limiter;
    private final FactChecker checker;
    private final AuditLog audit;
    private final VirusScanner scanner;
    private final NotificationService notifier;
    private final TemplateService templates;
    @org.springframework.beans.factory.annotation.Value("${studio.clamav.required:false}") private boolean scanRequired;

    public RequestService(JdbcTemplate db, ObjectMapper mapper, FileStorage storage, PdfReader pdf, OfficeTextReader office, Redactor redactor,
                          ClaudeClient claude, ClaudeRateLimiter limiter, FactChecker checker, AuditLog audit,
                          VirusScanner scanner, NotificationService notifier, TemplateService templates) {
        this.db = db; this.mapper = mapper; this.storage = storage; this.pdf = pdf; this.office = office; this.redactor = redactor;
        this.claude = claude; this.limiter = limiter; this.checker = checker; this.audit = audit; this.scanner = scanner; this.notifier = notifier;
        this.templates = templates;
    }

    private List<String> readPages(String ext, byte[] bytes) {
        try {
            return switch (ext) {
                case "docx" -> office.readDocx(bytes);
                case "doc" -> office.readDoc(bytes);
                case "jpg", "jpeg", "png" -> office.readImage(bytes);
                case "pptx" -> office.readPptx(bytes);
                case "txt" -> office.readTxt(bytes);
                default -> pdf.readPages(bytes);
            };
        } catch (IllegalArgumentException e) {
            throw ApiException.badRequest(e.getMessage());
        }
    }

    // ---------------------------------------------------------------- step 4: upload and find facts
    public Map<String, Object> create(Session user, Meta meta, List<MultipartFile> files) throws Exception {
        Trace trace = new Trace();
        if (!"FACULTY".equals(user.role())) throw ApiException.forbidden("Only faculty can create requests.");
        trace.step("Check sign-in and role", "Spring Security", "Faculty role, 2FA verified");

        if (files == null || files.isEmpty()) throw ApiException.badRequest("Upload at least one file (PDF, DOCX, DOC, PPTX, TXT, JPG or PNG).");
        MultipartFile paper = null;
        Map<MultipartFile, String> scanResults = new java.util.IdentityHashMap<>();
        for (MultipartFile f : files) {
            String ext = ext(f.getOriginalFilename());
            if (!ALLOWED.contains(ext)) throw ApiException.badRequest(f.getOriginalFilename() + ": use PDF, DOCX, DOC, PPTX, TXT, JPG or PNG.");
            if (f.getSize() > 20L * 1024 * 1024) throw ApiException.badRequest(f.getOriginalFilename() + " is larger than 20 MB.");
            if (!FileSignature.matches(ext, f.getBytes())) throw ApiException.badRequest(f.getOriginalFilename() + " does not look like a real ." + ext + " file.");
            var scan = scanner.scan(f.getBytes());
            if (scan.status() == VirusScanner.Status.INFECTED) {
                audit.log(user.email(), "UPLOAD_BLOCKED", f.getOriginalFilename() + ": " + scan.detail());
                throw ApiException.badRequest(f.getOriginalFilename() + " was blocked by the virus scanner (" + scan.detail() + ").");
            }
            if (scan.status() == VirusScanner.Status.UNAVAILABLE && scanRequired)
                throw new ApiException(503, "The virus scanner is not running, so uploads are paused. " + scan.detail());
            scanResults.put(f, scan.status() == VirusScanner.Status.CLEAN ? "clean" : "not-scanned");
            if (paper == null && READABLE.contains(ext)) paper = f;
        }
        // No document: the source is a picture (photo of a flyer or page). The dashboard sends source files before graphic photos.
        if (paper == null) paper = files.stream().filter(f -> PICTURES.contains(ext(f.getOriginalFilename()))).findFirst().orElse(null);
        if (paper == null) throw ApiException.badRequest("Add the file this article is based on.");
        trace.step("Check file types, sizes and viruses", "Spring Boot + ClamAV", files.size() + " file(s), under 20 MB each, " + scanResults.values().stream().filter("clean"::equals).count() + " scanned clean");
        // Read before saving anything, so a wrong or unreadable file leaves no half-made request behind.
        List<String> pages = readPages(ext(paper.getOriginalFilename()), paper.getBytes()).stream().map(p -> p.replace("\u0000", "")).toList();
        int words = pages.stream().mapToInt(p -> p.isBlank() ? 0 : p.trim().split("\\s+").length).sum();
        if (words < 5) throw ApiException.badRequest("No readable text was found in " + paper.getOriginalFilename()
            + ". If it is a scan, upload it as a clear JPG or PNG, or use a file with selectable text.");
        limiter.acquire(user.email());   // before anything is saved, so a rejected request leaves nothing behind

        Map<String, Object> answers = meta.answers() == null ? Map.of() : meta.answers();
        audiencesOf(answers);   // rejects more than 3 audiences before anything is saved
        String channel = meta.channels() == null || meta.channels().isEmpty() ? "website" : meta.channels().get(0);
        if (!Set.of("website", "instagram").contains(channel)) throw ApiException.badRequest("That channel is not available yet. Pick Website or Instagram.");
        Long layoutId = meta.layoutId();
        if (layoutId != null) {
            // Template system: the layout must be active, for this channel's format, and shared or this department's.
            Integer ok = db.queryForObject("SELECT count(*) FROM layout l JOIN channel_format f ON f.code = l.format_code WHERE l.id = ? AND l.status = 'active' AND f.channel = ? " +
                "AND (l.department_id IS NULL OR l.department_id = coalesce((SELECT department_id FROM app_user WHERE id = ?), 1))", Integer.class, layoutId, channel, user.userId());
            if (ok == null || ok == 0) throw ApiException.badRequest("That layout is not available for " + channel + ". Pick another one.");
        }
        // content_request.template still points at a graphic_template row (older requests render from it). With a layout,
        // any active template for the channel satisfies the column; the design itself comes from the layout.
        Long template = meta.template() == null ? null : meta.template().longValue();
        if (template == null && layoutId != null)
            template = db.query("SELECT id FROM graphic_template WHERE active AND channel = ? ORDER BY id LIMIT 1", rs -> rs.next() ? rs.getLong(1) : null, channel);
        if (template == null) template = 1L;
        Integer known = db.queryForObject("SELECT count(*) FROM graphic_template WHERE id = ? AND active AND channel = ?", Integer.class, template, channel);
        if ((known == null || known == 0) && layoutId == null) throw ApiException.badRequest("That graphic template is not available for " + channel + ". Pick another one.");
        Long club = clubOf(answers);
        Long id = db.queryForObject(
            "INSERT INTO content_request (owner_id, content_type, channel, answers, template, graphic_headline, department_id, destination, club_id, layout_id) " +
            "VALUES (?, ?, ?, ?, ?, ?, coalesce((SELECT department_id FROM app_user WHERE id = ?), 1), ?, ?, ?) RETURNING id",
            Long.class, user.userId(), String.valueOf(answers.getOrDefault("type", "Research paper")), channel,
            mapper.writeValueAsString(answers), template, meta.headline(), user.userId(), destinationOf(answers), club, layoutId);
        db.update("UPDATE content_request SET group_id = id WHERE id = ?", id);

        String paperName = paper.getOriginalFilename();
        List<String> scrubbedPages = new ArrayList<>();
        int removed = 0;
        List<String> kinds = new ArrayList<>();
        for (MultipartFile f : files) {
            byte[] bytes = f.getBytes();
            var path = storage.save(id, f.getOriginalFilename(), bytes);
            if (f == paper) {
                trace.step("Save request and files", "PostgreSQL", "CONTENT_REQUEST #" + id + ", files in uploads/request-" + id);
                trace.step("Read the document", ext(f.getOriginalFilename()).equals("pdf") ? "Apache PDFBox" : PICTURES.contains(ext(f.getOriginalFilename())) ? "Tesseract OCR" : "Office text reader", String.format("%,d words from %d pages", words, pages.size()));
                for (String p : pages) {
                    var r = redactor.scrub(p);
                    scrubbedPages.add(r.text());
                    removed += r.removed();
                    kinds.addAll(r.kinds());
                }
                trace.step("Remove student data", "Redaction filter", removed == 0 ? "Nothing found" : String.join(", ", kinds) + " removed before any AI call");
                db.update("INSERT INTO document (request_id, file_name, file_path, content_type, size_bytes, scan_result, page_count, scrubbed_text, pages_json, removed_count) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    id, f.getOriginalFilename(), path.toString(), f.getContentType(), f.getSize(), scanResults.get(f), pages.size(),
                    String.join("\n\n", scrubbedPages), mapper.writeValueAsString(scrubbedPages), removed);
            } else {
                db.update("INSERT INTO document (request_id, file_name, file_path, content_type, size_bytes, scan_result) VALUES (?, ?, ?, ?, ?, ?)",
                    id, f.getOriginalFilename(), path.toString(), f.getContentType(), f.getSize(), scanResults.get(f));
            }
        }

        trace.start();
        ClaudeClient.Reply reply;
        try {
            reply = claude.askForJson(Prompts.FACTS_SYSTEM, "<document>\n" + cap(String.join("\n\n", scrubbedPages), 15000) + "\n</document>");
        } catch (ApiException e) {
            remove(id);   // no facts came back, so don't keep an empty request
            throw e;
        }
        int pos = 0;
        for (String[] field : FACT_FIELDS) {
            JsonNode v = reply.json().path(field[0]);
            if (v.isMissingNode() || v.isNull() || v.asText().isBlank() || v.asText().equalsIgnoreCase("null")) continue;
            String value = v.asText().trim();
            db.update("INSERT INTO key_fact (request_id, position, fact_key, fact_value, source, confirmed) VALUES (?, ?, ?, ?, ?, false)",
                id, pos++, field[1], value, pageOf(scrubbedPages, value, paperName));
        }
        if (pos == 0) {
            remove(id);
            throw new ApiException(422, "No facts could be found in " + paperName + ". Check that it is the right file and content type, then try again.");
        }
        // Postings need their contact address. It is read here, not by the AI; the faculty member confirms or clears it.
        String contact = "Research paper".equals(answers.get("type")) ? null : Redactor.contactEmail(String.join("\n", pages));
        if (contact != null) db.update("INSERT INTO key_fact (request_id, position, fact_key, fact_value, source, confirmed) VALUES (?, ?, ?, ?, ?, false)",
            id, pos++, CONTACT, contact, paperName);
        trace.step("Find key facts", "Claude API", claude.model() + ", " + pos + " facts as JSON");
        String title = reply.json().path("title").asText(null);
        db.update("UPDATE content_request SET title = ?, last_trace = ? WHERE id = ?", title, mapper.writeValueAsString(trace.steps()), id);
        trace.step("Save key facts for you to confirm", "PostgreSQL", "KEY_FACT, " + pos + " rows");
        db.update("UPDATE content_request SET last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), "UPLOAD", "request " + id + ", " + paperName);
        return dto(id);
    }

    /** The wrong file was uploaded: remove the request before a post is written, so the faculty member can choose again. */
    public void discard(Session user, long id) throws Exception {
        Map<String, Object> req = own(user, id);
        if (!"Draft".equals(req.get("status"))) throw ApiException.conflict("This request already has a draft.");
        remove(id);
        audit.log(user.email(), "DISCARD", "request " + id);
    }

    private void remove(long id) throws java.io.IOException {
        db.update("DELETE FROM content_request WHERE id = ?", id);
        storage.delete(id);
    }

    // ---------------------------------------------------------------- steps 5-7: create the draft(s)
    /**
     * Writes one article per chosen audience. The first audience uses this request; every other audience gets its own
     * copy of the request (same facts and source files), so each post is checked, approved and published on its own.
     */
    public Map<String, Object> generate(Session user, long id, List<FactIn> facts) throws Exception {
        Map<String, Object> req = own(user, id);
        if (!"Draft".equals(req.get("status"))) throw ApiException.conflict("This request already has a draft.");
        if (facts == null || facts.isEmpty() || facts.stream().anyMatch(f -> f.key() == null || f.value() == null || !Boolean.TRUE.equals(f.confirmed())))
            throw ApiException.badRequest("Confirm every key fact first.");
        Map<String, Object> answers = mapper.readValue((String) req.get("answers"), new TypeReference<>() {});
        List<String> audiences = audiencesOf(answers);
        for (int i = 0; i < audiences.size(); i++) limiter.acquire(user.email());   // one Claude call per audience
        Trace trace = new Trace();

        db.update("DELETE FROM key_fact WHERE request_id = ?", id);
        int pos = 0;
        for (FactIn f : facts) db.update("INSERT INTO key_fact (request_id, position, fact_key, fact_value, source, confirmed) VALUES (?, ?, ?, ?, ?, true)",
            id, pos++, f.key(), f.value().trim(), f.source());
        trace.step("Save confirmed facts", "PostgreSQL", facts.size() + " facts confirmed by " + user.name());

        // The AI gets a placeholder instead of the contact address. An emptied box means "leave it out".
        String contact = facts.stream().filter(f -> CONTACT.equals(f.key())).map(f -> f.value().trim()).filter(v -> !v.isEmpty()).findFirst().orElse(null);
        List<Map<String, Object>> factRows = facts.stream().filter(f -> !f.value().isBlank())
            .map(f -> Map.<String, Object>of("key", f.key(), "value", CONTACT.equals(f.key()) ? CONTACT_TOKEN + " (write this placeholder exactly where the email address belongs)" : f.value())).toList();
        String terms = String.join(" ", facts.stream().filter(f -> Set.of("Title", "Authors").contains(f.key())).map(FactIn::value).toList());
        // Background for a public post: this department's entries meant for everyone or students, never faculty-only (HR, promotion) or sample text.
        List<String> background = db.queryForList(
            "SELECT heading || ': ' || text FROM kb_chunk WHERE department_id = ? AND audience IN ('all', 'student') AND source <> 'sample' " +
            "AND tsv @@ to_tsquery('english', ?) ORDER BY ts_rank(tsv, to_tsquery('english', ?)) DESC LIMIT 2",
            String.class, req.get("department_id"), orQuery(terms), orQuery(terms));
        trace.step("Find background", "PostgreSQL full-text search", background.isEmpty() ? "No matching passages" :
            background.size() + " passage(s), top match: " + background.get(0).split(":", 2)[0]);

        String title = (String) java.util.Objects.toString(req.get("title"), "your request");
        Integer dupes = db.queryForObject(
            "SELECT count(*) FROM content_request WHERE group_id IS DISTINCT FROM ? AND id <> ? AND status IN ('Published','Scheduled','Approved') AND updated_at > now() - interval '90 days' AND to_tsvector('english', coalesce(title,'')) @@ plainto_tsquery('english', ?)",
            Integer.class, req.get("group_id"), id, title == null ? "" : title);
        trace.step("Check for duplicates", "PostgreSQL", dupes == 0 ? "No similar post in the last 90 days" : dupes + " similar post(s) in the last 90 days");

        String docText = db.queryForObject("SELECT coalesce(string_agg(scrubbed_text, E'\\n\\n'), '') FROM document WHERE request_id = ? AND scrubbed_text IS NOT NULL", String.class, id);
        var dept = db.queryForMap("SELECT code, name FROM department WHERE id = ?", req.get("department_id"));
        trace.step("Build AI instructions", "Spring Boot", dept.get("code") + " rules + " + ("instagram".equals(req.get("channel")) ? "Instagram" : "Website") + " rules + answers + confirmed facts, one set per audience");

        // Ask Claude for every audience BEFORE saving anything, so a failure on the second one leaves no half-finished set.
        List<ArticleIn> articles = new ArrayList<>();
        for (String audience : audiences) {
            Map<String, Object> forThisPost = new LinkedHashMap<>(answers);
            forThisPost.put("audience", audience.isEmpty() ? List.of() : List.of(audience));
            trace.start();
            String system = "instagram".equals(req.get("channel"))
                ? Prompts.instagramSystem((String) dept.get("code"), (String) dept.get("name"))
                : Prompts.articleSystem((String) dept.get("code"), (String) dept.get("name"));
            var reply = claude.askForJson(system,
                Prompts.articleUser(forThisPost, factRows, background, docText));
            boolean insta = "instagram".equals(req.get("channel"));
            ArticleIn a = new ArticleIn(text(reply.json(), "headline"), text(reply.json(), "summary"), text(reply.json(), "body"),
                insta ? Hashtags.normalize(text(reply.json(), "cta"), (String) dept.get("code")) : text(reply.json(), "cta"), text(reply.json(), "altText"));
            a = withContact(a, contact);
            if (a.headline().isBlank() || a.body().isBlank()) throw new ApiException(502, "Claude's reply was missing the headline or body. Try again.");
            articles.add(a);
            trace.step("Write the article" + (audience.isEmpty() ? "" : " for " + audience), "Claude API", claude.model() + ", " + reply.outputTokens() + " output tokens, JSON validated");
        }

        List<Long> ids = new ArrayList<>();
        ids.add(id);
        for (int i = 1; i < audiences.size(); i++) ids.add(copyRequest(id));
        for (int i = 0; i < ids.size(); i++) {
            long rid = ids.get(i);
            Map<String, Object> mine = new LinkedHashMap<>(answers);
            mine.put("audience", audiences.get(i).isEmpty() ? List.of() : List.of(audiences.get(i)));
            Trace t = new Trace();
            t.steps().addAll(trace.steps());
            saveVersion(rid, articles.get(i), "claude", t);
            db.update("UPDATE content_request SET status = 'Needs review', audience = ?, answers = ?, updated_at = now(), last_trace = ? WHERE id = ?",
                audiences.get(i).isEmpty() ? null : audiences.get(i), mapper.writeValueAsString(mine), mapper.writeValueAsString(t.steps()), rid);
            audit.log(user.email(), "DRAFT_CREATED", "request " + rid + (audiences.get(i).isEmpty() ? "" : ", audience " + audiences.get(i)));
            designFor(rid, user.email());
        }
        return dto(id);
    }

    /** The club this post is for (answers.clubId), or null. It must be a club that exists and is still active. */
    private Long clubOf(Map<String, Object> answers) {
        Object v = answers.get("clubId");
        if (v == null || String.valueOf(v).isBlank()) return null;
        long id;
        try { id = Long.parseLong(String.valueOf(v).trim()); } catch (NumberFormatException e) { throw ApiException.badRequest("Pick a club from the list."); }
        Integer ok = db.queryForObject("SELECT count(*) FROM club WHERE id = ? AND active", Integer.class, id);
        if (ok == null || ok == 0) throw ApiException.badRequest("That club is not available. Pick another one or leave it empty.");
        return id;
    }

    /** A sibling post for another audience: same owner, facts and source files, its own draft and approval. */
    private long copyRequest(long sourceId) {
        Long nid = db.queryForObject(
            "INSERT INTO content_request (owner_id, title, content_type, channel, answers, template, graphic_headline, department_id, destination, group_id, last_trace, club_id, layout_id) " +
            "SELECT owner_id, title, content_type, channel, answers, template, graphic_headline, department_id, destination, group_id, last_trace, club_id, layout_id FROM content_request WHERE id = ? RETURNING id",
            Long.class, sourceId);
        db.update("INSERT INTO key_fact (request_id, position, fact_key, fact_value, source, confirmed) SELECT ?, position, fact_key, fact_value, source, confirmed FROM key_fact WHERE request_id = ?", nid, sourceId);
        db.update("INSERT INTO document (request_id, file_name, file_path, content_type, size_bytes, scan_result, page_count, scrubbed_text, pages_json, removed_count) " +
            "SELECT ?, file_name, file_path, content_type, size_bytes, scan_result, page_count, scrubbed_text, pages_json, removed_count FROM document WHERE request_id = ?", nid, sourceId);
        return nid;
    }

    // ---------------------------------------------------------------- step 8: faculty edits
    public Map<String, Object> saveDraft(Session user, long id, ArticleIn a) throws Exception {
        Map<String, Object> req = own(user, id);
        if (!Set.of("Needs review", "Sent back").contains(req.get("status"))) throw ApiException.conflict("This draft can't be edited now.");
        Trace trace = new Trace();
        saveVersion(id, a, user.email(), trace);
        db.update("UPDATE content_request SET updated_at = now(), last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), "DRAFT_EDITED", "request " + id);
        return dto(id);
    }

    public Map<String, Object> submit(Session user, long id) throws Exception {
        Map<String, Object> req = own(user, id);
        if (!Set.of("Needs review", "Sent back").contains(req.get("status"))) throw ApiException.conflict("This request was already submitted.");
        if (blocked(latestDraftId(id))) throw ApiException.conflict("Fix the red sentence or blocking issue before submitting.");
        designFor(id, user.email());
        if (templates.blocked(id)) throw ApiException.conflict("Fix the blocking issue on the graphic (see its checks) before submitting.");
        if ("personal".equals(req.get("destination"))) {
            // A faculty member's own accounts need no approval. Official department and college pages always do.
            db.update("UPDATE content_request SET status = 'Approved', comment = 'For your own accounts: no approval needed.', updated_at = now() WHERE id = ?", id);
            audit.log(user.email(), "READY_PERSONAL", "request " + id + ", no approval needed");
            return dto(id);
        }
        db.update("UPDATE content_request SET status = 'In review', comment = NULL, updated_at = now() WHERE id = ?", id);
        audit.log(user.email(), "SUBMITTED", "request " + id);
        return dto(id);
    }

    // ---------------------------------------------------------------- step 9: approver
    public Map<String, Object> approve(Session user, long id, String comment) throws Exception {
        Trace trace = new Trace();
        if (!"APPROVER".equals(user.role())) throw ApiException.forbidden("Only an approver can approve a request.");
        Map<String, Object> req = row(id);
        trace.step("Check approver role", "Spring Security", "APPROVER role");
        requireSameDepartment(user, req);
        if (!"In review".equals(req.get("status"))) throw ApiException.conflict("Only drafts waiting for approval can be approved.");
        if (((Number) req.get("owner_id")).longValue() == user.userId()) throw ApiException.forbidden("Nobody can approve their own request.");
        long draftId = latestDraftId(id);
        if (blocked(draftId)) throw ApiException.conflict("Approval blocked: a claim contradicts the source.");
        designFor(id, user.email());
        if (templates.blocked(id)) throw ApiException.conflict("Approval blocked: the graphic has a blocking issue.");
        String fp = fingerprint(draftId);
        trace.step("Fingerprint the approved version", "SHA-256", fp.substring(0, 16) + "…");
        db.update("INSERT INTO approval (request_id, draft_id, approver_id, decision, comment, fingerprint) VALUES (?, ?, ?, 'APPROVED', ?, ?)",
            id, draftId, user.userId(), comment, fp);
        db.update("UPDATE content_request SET status = 'Approved', comment = ?, updated_at = now(), last_trace = ? WHERE id = ?",
            comment, mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), "APPROVED", "request " + id + ", " + fp);
        trace.step("Save approval and audit log", "PostgreSQL", "APPROVAL, AUDIT_LOG");
        db.update("UPDATE content_request SET last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        notifier.notifyOwner(id, "decision", "Approved: " + java.util.Objects.toString(req.get("title"), "your request"),
            "Your request was approved by " + user.email() + "." + (comment == null || comment.isBlank() ? "" : "\n\nComment: " + comment));
        return dto(id);
    }

    public Map<String, Object> sendBack(Session user, long id, String comment) throws Exception {
        if (!"APPROVER".equals(user.role())) throw ApiException.forbidden("Only an approver can send a request back.");
        Map<String, Object> req = row(id);
        requireSameDepartment(user, req);
        if (!"In review".equals(req.get("status"))) throw ApiException.conflict("Only drafts waiting for approval can be sent back.");
        String c = comment == null || comment.isBlank() ? "Please revise." : comment;
        db.update("INSERT INTO approval (request_id, draft_id, approver_id, decision, comment) VALUES (?, ?, ?, 'SENT_BACK', ?)", id, latestDraftId(id), user.userId(), c);
        db.update("UPDATE content_request SET status = 'Sent back', comment = ?, updated_at = now() WHERE id = ?", c, id);
        audit.log(user.email(), "SENT_BACK", "request " + id);
        notifier.notifyOwner(id, "decision", "Sent back for changes: " + java.util.Objects.toString(req.get("title"), "your request"), "Your request was sent back by " + user.email() + ".\n\nComment: " + c);
        return dto(id);
    }

    // ---------------------------------------------------------------- step 10: publish on CIS News
    public Map<String, Object> publish(Session user, long id, String date) throws Exception {
        Map<String, Object> req = own(user, id);
        if (!"Approved".equals(req.get("status"))) throw ApiException.conflict("Only approved posts can be published.");
        if ("personal".equals(req.get("destination"))) return markPosted(user, id);
        LocalDate on = date == null || date.isBlank() ? LocalDate.now() : LocalDate.parse(date);
        Trace trace = new Trace();
        String approved = db.queryForObject("SELECT fingerprint FROM approval WHERE request_id = ? AND decision = 'APPROVED' ORDER BY id DESC LIMIT 1", String.class, id);
        if (!fingerprint(latestDraftId(id)).equals(approved)) throw ApiException.conflict("The post changed after approval. It needs to be approved again.");
        trace.step("Re-check approval fingerprint", "SHA-256", "Matches the approved version");
        String status = on.isAfter(LocalDate.now()) ? "Scheduled" : "Published";
        db.update("UPDATE content_request SET status = ?, publish_on = ?, updated_at = now() WHERE id = ?", status, on, id);
        trace.step(status.equals("Published") ? "Publish to CIS News" : "Schedule for CIS News", "PostgreSQL", "publish_on " + on);
        trace.step("Serve on the public site", "Public news API", "GET /api/public/news now includes it" + (status.equals("Scheduled") ? " on " + on : ""));
        db.update("UPDATE content_request SET last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), status.toUpperCase(Locale.ROOT), "request " + id + " on " + on);
        notifier.notifyOwner(id, "scheduled", (status.equals("Published") ? "Published on CIS News: " : "Scheduled on CIS News: ") + java.util.Objects.toString(req.get("title"), "your request"),
            "Your post " + (status.equals("Published") ? "is now live on CIS News." : "will appear on CIS News on " + on + "."));
        return dto(id);
    }

    /** Posts for a faculty member's own accounts: the system never posts, the faculty member copies the text and marks it posted. */
    private Map<String, Object> markPosted(Session user, long id) throws Exception {
        Trace trace = new Trace();
        db.update("UPDATE content_request SET status = 'Posted', publish_on = current_date, updated_at = now() WHERE id = ?", id);
        trace.step("Mark as posted on your own accounts", "PostgreSQL", "Not shown on the official CIS News site");
        db.update("UPDATE content_request SET last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), "POSTED_PERSONAL", "request " + id);
        return dto(id);
    }

    // ---------------------------------------------------------------- reading
    public List<Map<String, Object>> list(Session user) throws Exception {
        // Approvers and admins see their own department's requests; faculty see their own.
        List<Long> ids = isStaff(user)
            ? db.queryForList("SELECT id FROM content_request WHERE department_id = coalesce((SELECT department_id FROM app_user WHERE id = ?), 1) ORDER BY updated_at DESC", Long.class, user.userId())
            : db.queryForList("SELECT id FROM content_request WHERE owner_id = ? ORDER BY updated_at DESC", Long.class, user.userId());
        List<Map<String, Object>> out = new ArrayList<>();
        for (Long id : ids) out.add(dto(id));
        return out;
    }

    public Map<String, Object> get(Session user, long id) throws Exception {
        if (isStaff(user)) { requireSameDepartment(user, row(id)); return dto(id); }
        own(user, id);
        return dto(id);
    }

    /** Everything the dashboard shows for one request, in the shape documented in the dashboard README. */
    public Map<String, Object> dto(long id) throws Exception {
        db.update("UPDATE content_request SET status = 'Published' WHERE id = ? AND status = 'Scheduled' AND publish_on <= current_date", id);
        Map<String, Object> r = db.queryForMap("SELECT r.*, u.email AS owner, (SELECT code FROM department WHERE id = r.department_id) AS department_code, (SELECT name FROM graphic_template WHERE id = r.template) AS template_name, to_char(r.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS updated_iso FROM content_request r JOIN app_user u ON u.id = r.owner_id WHERE r.id = ?", id);
        Map<String, Object> d = new LinkedHashMap<>();
        d.put("requestId", id);
        d.put("title", r.get("title") == null ? "New request" : r.get("title"));
        d.put("contentType", r.get("content_type"));
        d.put("channel", r.get("channel"));
        d.put("status", r.get("status"));
        d.put("owner", r.get("owner"));
        d.put("updatedAt", r.get("updated_iso"));
        d.put("answers", mapper.readValue((String) r.get("answers"), new TypeReference<Map<String, Object>>() {}));
        d.put("template", r.get("template"));
        d.put("templateName", r.get("template_name"));
        d.put("layoutId", r.get("layout_id"));
        var spec = db.queryForList("SELECT name, width, height, layout, bg_color AS \"bgColor\", accent_color AS \"accentColor\", text_color AS \"textColor\", footer_text AS \"footerText\", photo_shape AS \"photoShape\" FROM graphic_template WHERE id = ?", r.get("template"));
        d.put("templateSpec", spec.isEmpty() ? null : spec.get(0));
        d.put("department", r.get("department_code"));
        d.put("destination", r.get("destination"));
        d.put("audience", r.get("audience"));
        d.put("groupId", r.get("group_id"));
        d.put("siblings", r.get("group_id") == null ? List.of() :
            db.queryForList("SELECT id AS \"requestId\", audience, status FROM content_request WHERE group_id = ? AND id <> ? ORDER BY id", r.get("group_id"), id));
        d.put("graphicHeadline", r.get("graphic_headline"));
        d.put("comment", r.get("comment"));
        d.put("publishOn", r.get("publish_on") == null ? null : r.get("publish_on").toString());
        d.put("trace", mapper.readValue((String) r.get("last_trace"), new TypeReference<List<Map<String, Object>>>() {}));

        d.put("files", db.queryForList("SELECT file_name AS name, size_bytes AS size, scan_result AS scan FROM document WHERE request_id = ? ORDER BY id", id));
        Integer removed = db.queryForObject("SELECT coalesce(sum(removed_count), 0) FROM document WHERE request_id = ?", Integer.class, id);
        d.put("privacy", Map.of("removed", removed, "note", removed == 0
            ? "No student data was found in your files."
            : removed + " item" + (removed > 1 ? "s" : "") + " of student data (IDs, emails or grades) were found and removed before anything was sent to the AI."));
        d.put("facts", db.queryForList("SELECT fact_key AS key, fact_value AS value, confirmed, source FROM key_fact WHERE request_id = ? ORDER BY position", id));

        Long draftId = db.query("SELECT id FROM draft WHERE request_id = ? ORDER BY version DESC LIMIT 1", rs -> rs.next() ? rs.getLong(1) : null, id);
        if (draftId != null) {
            var a = db.queryForMap("SELECT version, headline, summary, body, cta, alt_text FROM draft WHERE id = ?", draftId);
            d.put("version", a.get("version"));
            d.put("article", Map.of("headline", a.get("headline"), "summary", a.get("summary"), "body", a.get("body"),
                "cta", a.get("cta"), "altText", a.get("alt_text") == null ? "" : a.get("alt_text")));
            List<Map<String, Object>> sentences = new ArrayList<>();
            for (var s : db.queryForList("SELECT text, status, source, fix_from, fix_to FROM sentence_check WHERE draft_id = ? ORDER BY position", draftId)) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("text", s.get("text")); m.put("status", s.get("status")); m.put("source", s.get("source"));
                if (s.get("fix_from") != null) m.put("fix", Map.of("from", s.get("fix_from"), "to", s.get("fix_to")));
                sentences.add(m);
            }
            d.put("sentences", sentences);
            d.put("checks", db.queryForList("SELECT level, label FROM check_result WHERE draft_id = ? ORDER BY id", draftId));
            d.put("graphicChecks", templates.checksFor(id));
            d.put("blocked", blocked(draftId) || templates.blocked(id));
            d.put("fingerprint", db.query("SELECT fingerprint FROM approval WHERE request_id = ? AND decision = 'APPROVED' ORDER BY id DESC LIMIT 1",
                rs -> rs.next() ? rs.getString(1) : null, id));
        }
        return d;
    }

    // ---------------------------------------------------------------- helpers
    private void saveVersion(long id, ArticleIn a, String by, Trace trace) throws Exception {
        Integer v = db.queryForObject("SELECT coalesce(max(version), 0) + 1 FROM draft WHERE request_id = ?", Integer.class, id);
        Long draftId = db.queryForObject("INSERT INTO draft (request_id, version, headline, summary, body, cta, alt_text, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?) RETURNING id",
            Long.class, id, v, nz(a.headline()), nz(a.summary()), nz(a.body()), nz(a.cta()), a.altText(), by);
        trace.step("Save draft version " + v, "PostgreSQL", "DRAFT" + (v > 1 ? ", edit by " + by : ""));

        List<FactChecker.Fact> facts = db.query("SELECT fact_key, fact_value, source FROM key_fact WHERE request_id = ? AND confirmed ORDER BY position",
            (rs, i) -> new FactChecker.Fact(rs.getString(1), rs.getString(2), rs.getString(3)), id);
        var doc = db.query("SELECT file_name, pages_json FROM document WHERE request_id = ? AND pages_json IS NOT NULL ORDER BY id LIMIT 1",
            rs -> rs.next() ? new String[]{rs.getString(1), rs.getString(2)} : new String[]{"your document", "[]"}, id);
        List<String> pages = mapper.readValue(doc[1], new TypeReference<>() {});
        var result = checker.check(new FactChecker.Article(nz(a.headline()), nz(a.summary()), nz(a.body()), nz(a.cta()), a.altText()), facts, pages, doc[0]);
        int pos = 0;
        for (var s : result.sentences()) {
            @SuppressWarnings("unchecked") Map<String, Object> fix = (Map<String, Object>) s.get("fix");
            db.update("INSERT INTO sentence_check (draft_id, position, text, status, source, fix_from, fix_to) VALUES (?, ?, ?, ?, ?, ?, ?)",
                draftId, pos++, s.get("text"), s.get("status"), s.get("source"), fix == null ? null : fix.get("from"), fix == null ? null : fix.get("to"));
        }
        for (var c : result.checks()) db.update("INSERT INTO check_result (draft_id, level, label) VALUES (?, ?, ?)", draftId, c.get("level"), c.get("label"));
        long red = result.sentences().stream().filter(s -> "contradicted".equals(s.get("status"))).count();
        trace.step("Check every sentence", "Fact-check engine", result.sentences().size() + " sentences, " + red + " contradicted");
        trace.step("Brand and accessibility rules", "Check engine", result.checks().size() + " rules, " + (result.blocked() ? "blocking issue" : "no blocking issues"));
    }

    static final int MAX_AUDIENCES = 3;

    /** The audiences picked for a request (one post is written per audience). Returns [""] when none was picked. */
    static List<String> audiencesOf(Map<String, Object> answers) {
        Object a = answers.get("audience");
        List<String> out = new ArrayList<>();
        List<?> raw = a instanceof List<?> l ? l : a == null ? List.of() : List.of(a);
        for (Object o : raw) {
            String v = String.valueOf(o).trim();
            if (v.length() > 60) v = v.substring(0, 60);
            if (!v.isEmpty() && !out.contains(v)) out.add(v);
        }
        if (out.size() > MAX_AUDIENCES)
            throw ApiException.badRequest("Pick at most " + MAX_AUDIENCES + " audiences. Each one gets its own post.");
        if (out.isEmpty()) out.add("");
        return out;
    }

    /** "My own accounts" means a faculty member's personal social media; anything else is an official department or college page. */
    static String destinationOf(Map<String, Object> answers) {
        return "My own accounts".equals(String.valueOf(answers.get("destination"))) ? "personal" : "official";
    }

    private static boolean isStaff(Session user) { return "APPROVER".equals(user.role()) || "ADMIN".equals(user.role()); }

    /** An approver only works on their own department's requests. */
    private void requireSameDepartment(Session user, Map<String, Object> req) {
        Object requestDept = req.get("department_id");
        if (requestDept == null) return;
        Long mine = db.query("SELECT department_id FROM app_user WHERE id = ?", rs -> rs.next() ? rs.getLong(1) : null, user.userId());
        if (mine != null && mine.longValue() != ((Number) requestDept).longValue())
            throw ApiException.forbidden("This request belongs to another department.");
    }

    private Map<String, Object> row(long id) {
        var rows = db.queryForList("SELECT * FROM content_request WHERE id = ?", id);
        if (rows.isEmpty()) throw ApiException.notFound("Request " + id + " was not found.");
        return rows.get(0);
    }

    private Map<String, Object> own(Session user, long id) {
        Map<String, Object> r = row(id);
        if (((Number) r.get("owner_id")).longValue() != user.userId()) throw ApiException.forbidden("This request belongs to someone else.");
        return r;
    }

    private long latestDraftId(long id) {
        Long d = db.query("SELECT id FROM draft WHERE request_id = ? ORDER BY version DESC LIMIT 1", rs -> rs.next() ? rs.getLong(1) : null, id);
        if (d == null) throw ApiException.conflict("This request has no draft yet.");
        return d;
    }

    private boolean blocked(long draftId) {
        Integer n = db.queryForObject("SELECT count(*) FROM check_result WHERE draft_id = ? AND level = 'block'", Integer.class, draftId);
        return n != null && n > 0;
    }

    private String fingerprint(long draftId) throws Exception {
        var a = db.queryForMap("SELECT headline, summary, body, cta, coalesce(alt_text, '') AS alt FROM draft WHERE id = ?", draftId);
        String s = a.get("headline") + "\n" + a.get("summary") + "\n" + a.get("body") + "\n" + a.get("cta") + "\n" + a.get("alt");
        // The graphic is part of what gets approved: a design change after approval means approval again.
        Long requestId = db.query("SELECT request_id FROM draft WHERE id = ?", rs -> rs.next() ? rs.getLong(1) : null, draftId);
        String design = requestId == null ? null : templates.documentHash(requestId);
        if (design != null) s += "\n" + design;
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
    }

    /** Creates or refreshes a request's saved design (template system). A design problem never stops the article itself. */
    private void designFor(long id, String by) {
        try { templates.ensureInstance(id, by); }
        catch (Exception e) { audit.log(by, "DESIGN_ERROR", "request " + id + ": " + e.getMessage()); }
    }

    /** "Efficient AI Models" -> "efficient | ai | models" for to_tsquery (matches any word). */
    private static String orQuery(String text) {
        List<String> words = new ArrayList<>();
        for (String w : text.toLowerCase(Locale.ROOT).split("[^a-z0-9]+")) if (w.length() > 2) words.add(w);
        return words.isEmpty() ? "cis" : String.join(" | ", words);
    }

    private static String pageOf(List<String> pages, String value, String file) {
        String probe = value.length() > 30 ? value.substring(0, 30) : value;
        for (int i = 0; i < pages.size(); i++) if (pages.get(i).toLowerCase(Locale.ROOT).contains(probe.toLowerCase(Locale.ROOT))) return file + " p." + (i + 1);
        return file;
    }

    private static String ext(String name) {
        int i = name == null ? -1 : name.lastIndexOf('.');
        return i < 0 ? "" : name.substring(i + 1).toLowerCase(Locale.ROOT);
    }

    /** Puts the real address where the placeholder is, and adds a contact line if the AI left it out. */
    static ArticleIn withContact(ArticleIn a, String email) {
        String with = email == null ? "" : email;
        String body = a.body().replace(CONTACT_TOKEN, with), cta = a.cta().replace(CONTACT_TOKEN, with);
        String summary = a.summary().replace(CONTACT_TOKEN, with);
        if (email != null && !body.isBlank() && !(body + cta).contains(email)) body += "\n\nContact: " + email;
        return new ArticleIn(a.headline().replace(CONTACT_TOKEN, with), summary, body, cta, a.altText().replace(CONTACT_TOKEN, with));
    }

    private static String text(JsonNode n, String f) { return n.path(f).isNull() ? "" : n.path(f).asText("").trim(); }
    private static String nz(String s) { return s == null ? "" : s.trim(); }
    private static String cap(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }
}
