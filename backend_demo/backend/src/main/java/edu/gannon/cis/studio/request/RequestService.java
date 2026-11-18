package edu.gannon.cis.studio.request;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.ai.ClaudeClient;
import edu.gannon.cis.studio.ai.ClaudeRateLimiter;
import edu.gannon.cis.studio.ai.Prompts;
import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.common.Trace;
import edu.gannon.cis.studio.document.FileStorage;
import edu.gannon.cis.studio.document.FileSignature;
import edu.gannon.cis.studio.document.OfficeTextReader;
import edu.gannon.cis.studio.document.PdfReader;
import edu.gannon.cis.studio.factcheck.FactChecker;
import edu.gannon.cis.studio.security.AuditLog;
import edu.gannon.cis.studio.security.Redactor;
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
    public record Meta(Map<String, Object> answers, List<String> channels, Integer template, String headline) {}
    public record FactIn(String key, String value, Boolean confirmed, String source) {}
    public record ArticleIn(String headline, String summary, String body, String cta, String altText) {}

    private static final Set<String> READABLE = Set.of("pdf", "docx", "pptx", "txt");
    private static final Set<String> ALLOWED = Set.of("pdf", "docx", "pptx", "txt", "jpg", "jpeg", "png");
    private static final List<String[]> FACT_FIELDS = List.of(
        new String[]{"title", "Title"}, new String[]{"authors", "Authors"}, new String[]{"published", "Published"},
        new String[]{"mainFinding", "Main finding"}, new String[]{"link", "Link"},
        new String[]{"eventDate", "When"}, new String[]{"eventPlace", "Where"});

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

    public RequestService(JdbcTemplate db, ObjectMapper mapper, FileStorage storage, PdfReader pdf, OfficeTextReader office, Redactor redactor,
                          ClaudeClient claude, ClaudeRateLimiter limiter, FactChecker checker, AuditLog audit) {
        this.db = db; this.mapper = mapper; this.storage = storage; this.pdf = pdf; this.office = office; this.redactor = redactor;
        this.claude = claude; this.limiter = limiter; this.checker = checker; this.audit = audit;
    }

    private List<String> readPages(String ext, byte[] bytes) {
        try {
            return switch (ext) {
                case "docx" -> office.readDocx(bytes);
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

        if (files == null || files.isEmpty()) throw ApiException.badRequest("Upload at least one document (PDF, DOCX, PPTX or TXT).");
        MultipartFile paper = null;
        for (MultipartFile f : files) {
            String ext = ext(f.getOriginalFilename());
            if (!ALLOWED.contains(ext)) throw ApiException.badRequest(f.getOriginalFilename() + ": use PDF, DOCX, PPTX, TXT, JPG or PNG.");
            if (f.getSize() > 20L * 1024 * 1024) throw ApiException.badRequest(f.getOriginalFilename() + " is larger than 20 MB.");
            if (!FileSignature.matches(ext, f.getBytes())) throw ApiException.badRequest(f.getOriginalFilename() + " does not look like a real ." + ext + " file.");
            if (paper == null && READABLE.contains(ext)) paper = f;
        }
        if (paper == null) throw ApiException.badRequest("Add the PDF, DOCX, PPTX or TXT file this article is based on.");
        trace.step("Check file types and sizes", "Spring Boot", files.size() + " file(s), under 20 MB each");
        limiter.acquire(user.email());   // before anything is saved, so a rejected request leaves nothing behind

        Map<String, Object> answers = meta.answers() == null ? Map.of() : meta.answers();
        Long id = db.queryForObject(
            "INSERT INTO content_request (owner_id, content_type, channel, answers, template, graphic_headline) VALUES (?, ?, 'website', ?, ?, ?) RETURNING id",
            Long.class, user.userId(), String.valueOf(answers.getOrDefault("type", "Research paper")),
            mapper.writeValueAsString(answers), meta.template() == null ? 0 : meta.template(), meta.headline());

        String paperName = paper.getOriginalFilename();
        List<String> scrubbedPages = new ArrayList<>();
        int removed = 0;
        List<String> kinds = new ArrayList<>();
        for (MultipartFile f : files) {
            byte[] bytes = f.getBytes();
            var path = storage.save(id, f.getOriginalFilename(), bytes);
            if (f == paper) {
                trace.step("Save request and files", "PostgreSQL", "CONTENT_REQUEST #" + id + ", files in uploads/request-" + id);
                List<String> pages = readPages(ext(f.getOriginalFilename()), bytes);
                int words = pages.stream().mapToInt(p -> p.isBlank() ? 0 : p.split("\\s+").length).sum();
                trace.step("Read the document", ext(f.getOriginalFilename()).equals("pdf") ? "Apache PDFBox" : "Office text reader", String.format("%,d words from %d pages", words, pages.size()));
                for (String p : pages) {
                    var r = redactor.scrub(p);
                    scrubbedPages.add(r.text());
                    removed += r.removed();
                    kinds.addAll(r.kinds());
                }
                trace.step("Remove student data", "Redaction filter", removed == 0 ? "Nothing found" : String.join(", ", kinds) + " removed before any AI call");
                db.update("INSERT INTO document (request_id, file_name, file_path, content_type, size_bytes, scan_result, page_count, scrubbed_text, pages_json, removed_count) VALUES (?, ?, ?, ?, ?, 'type-checked', ?, ?, ?, ?)",
                    id, f.getOriginalFilename(), path.toString(), f.getContentType(), f.getSize(), pages.size(),
                    String.join("\n\n", scrubbedPages), mapper.writeValueAsString(scrubbedPages), removed);
            } else {
                db.update("INSERT INTO document (request_id, file_name, file_path, content_type, size_bytes, scan_result) VALUES (?, ?, ?, ?, ?, 'type-checked')",
                    id, f.getOriginalFilename(), path.toString(), f.getContentType(), f.getSize());
            }
        }

        trace.start();
        var reply = claude.askForJson(Prompts.FACTS_SYSTEM, "<document>\n" + cap(String.join("\n\n", scrubbedPages), 15000) + "\n</document>");
        int pos = 0;
        for (String[] field : FACT_FIELDS) {
            JsonNode v = reply.json().path(field[0]);
            if (v.isMissingNode() || v.isNull() || v.asText().isBlank() || v.asText().equalsIgnoreCase("null")) continue;
            String value = v.asText().trim();
            db.update("INSERT INTO key_fact (request_id, position, fact_key, fact_value, source, confirmed) VALUES (?, ?, ?, ?, ?, false)",
                id, pos++, field[1], value, pageOf(scrubbedPages, value, paperName));
        }
        trace.step("Find key facts", "Claude API", claude.model() + ", " + pos + " facts as JSON");
        String title = reply.json().path("title").asText(null);
        db.update("UPDATE content_request SET title = ?, last_trace = ? WHERE id = ?", title, mapper.writeValueAsString(trace.steps()), id);
        trace.step("Save key facts for you to confirm", "PostgreSQL", "KEY_FACT, " + pos + " rows");
        db.update("UPDATE content_request SET last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), "UPLOAD", "request " + id + ", " + paperName);
        return dto(id);
    }

    // ---------------------------------------------------------------- steps 5-7: create the draft
    public Map<String, Object> generate(Session user, long id, List<FactIn> facts) throws Exception {
        Map<String, Object> req = own(user, id);
        if (!"Draft".equals(req.get("status"))) throw ApiException.conflict("This request already has a draft.");
        if (facts == null || facts.isEmpty() || facts.stream().anyMatch(f -> !Boolean.TRUE.equals(f.confirmed())))
            throw ApiException.badRequest("Confirm every key fact first.");
        limiter.acquire(user.email());
        Trace trace = new Trace();

        db.update("DELETE FROM key_fact WHERE request_id = ?", id);
        int pos = 0;
        for (FactIn f : facts) db.update("INSERT INTO key_fact (request_id, position, fact_key, fact_value, source, confirmed) VALUES (?, ?, ?, ?, ?, true)",
            id, pos++, f.key(), f.value().trim(), f.source());
        trace.step("Save confirmed facts", "PostgreSQL", facts.size() + " facts confirmed by " + user.name());

        List<Map<String, Object>> factRows = facts.stream().map(f -> Map.<String, Object>of("key", f.key(), "value", f.value())).toList();
        String terms = String.join(" ", facts.stream().filter(f -> Set.of("Title", "Authors").contains(f.key())).map(FactIn::value).toList());
        List<String> background = db.queryForList(
            "SELECT heading || ': ' || text FROM kb_chunk WHERE tsv @@ to_tsquery('english', ?) ORDER BY ts_rank(tsv, to_tsquery('english', ?)) DESC LIMIT 2",
            String.class, orQuery(terms), orQuery(terms));
        trace.step("Find background", "PostgreSQL full-text search", background.isEmpty() ? "No matching passages" :
            background.size() + " passage(s), top match: " + background.get(0).split(":", 2)[0]);

        String title = (String) req.get("title");
        Integer dupes = db.queryForObject(
            "SELECT count(*) FROM content_request WHERE id <> ? AND status IN ('Published','Scheduled','Approved') AND updated_at > now() - interval '90 days' AND to_tsvector('english', coalesce(title,'')) @@ plainto_tsquery('english', ?)",
            Integer.class, id, title == null ? "" : title);
        trace.step("Check for duplicates", "PostgreSQL", dupes == 0 ? "No similar post in the last 90 days" : dupes + " similar post(s) in the last 90 days");

        Map<String, Object> answers = mapper.readValue((String) req.get("answers"), new TypeReference<>() {});
        String docText = db.queryForObject("SELECT coalesce(string_agg(scrubbed_text, E'\\n\\n'), '') FROM document WHERE request_id = ? AND scrubbed_text IS NOT NULL", String.class, id);
        trace.step("Build AI instructions", "Spring Boot", "Gannon rules + Website rules + answers + confirmed facts");

        var reply = claude.askForJson(Prompts.articleSystem(), Prompts.articleUser(answers, factRows, background, docText));
        ArticleIn a = new ArticleIn(text(reply.json(), "headline"), text(reply.json(), "summary"), text(reply.json(), "body"),
            text(reply.json(), "cta"), text(reply.json(), "altText"));
        if (a.headline().isBlank() || a.body().isBlank()) throw new ApiException(502, "Claude's reply was missing the headline or body. Try again.");
        trace.step("Write the article", "Claude API", claude.model() + ", " + reply.outputTokens() + " output tokens, JSON validated");

        saveVersion(id, a, "claude", trace);
        db.update("UPDATE content_request SET status = 'Needs review', updated_at = now(), last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), "DRAFT_CREATED", "request " + id);
        return dto(id);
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
        if (!"In review".equals(req.get("status"))) throw ApiException.conflict("Only drafts waiting for approval can be approved.");
        if (((Number) req.get("owner_id")).longValue() == user.userId()) throw ApiException.forbidden("Nobody can approve their own request.");
        long draftId = latestDraftId(id);
        if (blocked(draftId)) throw ApiException.conflict("Approval blocked: a claim contradicts the source.");
        String fp = fingerprint(draftId);
        trace.step("Fingerprint the approved version", "SHA-256", fp.substring(0, 16) + "…");
        db.update("INSERT INTO approval (request_id, draft_id, approver_id, decision, comment, fingerprint) VALUES (?, ?, ?, 'APPROVED', ?, ?)",
            id, draftId, user.userId(), comment, fp);
        db.update("UPDATE content_request SET status = 'Approved', comment = ?, updated_at = now(), last_trace = ? WHERE id = ?",
            comment, mapper.writeValueAsString(trace.steps()), id);
        audit.log(user.email(), "APPROVED", "request " + id + ", " + fp);
        trace.step("Save approval and audit log", "PostgreSQL", "APPROVAL, AUDIT_LOG");
        db.update("UPDATE content_request SET last_trace = ? WHERE id = ?", mapper.writeValueAsString(trace.steps()), id);
        return dto(id);
    }

    public Map<String, Object> sendBack(Session user, long id, String comment) throws Exception {
        if (!"APPROVER".equals(user.role())) throw ApiException.forbidden("Only an approver can send a request back.");
        Map<String, Object> req = row(id);
        if (!"In review".equals(req.get("status"))) throw ApiException.conflict("Only drafts waiting for approval can be sent back.");
        String c = comment == null || comment.isBlank() ? "Please revise." : comment;
        db.update("INSERT INTO approval (request_id, draft_id, approver_id, decision, comment) VALUES (?, ?, ?, 'SENT_BACK', ?)", id, latestDraftId(id), user.userId(), c);
        db.update("UPDATE content_request SET status = 'Sent back', comment = ?, updated_at = now() WHERE id = ?", c, id);
        audit.log(user.email(), "SENT_BACK", "request " + id);
        return dto(id);
    }

    // ---------------------------------------------------------------- step 10: publish on CIS News
    public Map<String, Object> publish(Session user, long id, String date) throws Exception {
        Map<String, Object> req = own(user, id);
        if (!"Approved".equals(req.get("status"))) throw ApiException.conflict("Only approved posts can be published.");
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
        return dto(id);
    }

    // ---------------------------------------------------------------- reading
    public List<Map<String, Object>> list(Session user) throws Exception {
        List<Long> ids = "APPROVER".equals(user.role())
            ? db.queryForList("SELECT id FROM content_request ORDER BY updated_at DESC", Long.class)
            : db.queryForList("SELECT id FROM content_request WHERE owner_id = ? ORDER BY updated_at DESC", Long.class, user.userId());
        List<Map<String, Object>> out = new ArrayList<>();
        for (Long id : ids) out.add(dto(id));
        return out;
    }

    public Map<String, Object> get(Session user, long id) throws Exception {
        if ("APPROVER".equals(user.role())) { row(id); return dto(id); }
        own(user, id);
        return dto(id);
    }

    /** Everything the dashboard shows for one request, in the shape documented in the dashboard README. */
    public Map<String, Object> dto(long id) throws Exception {
        db.update("UPDATE content_request SET status = 'Published' WHERE id = ? AND status = 'Scheduled' AND publish_on <= current_date", id);
        Map<String, Object> r = db.queryForMap("SELECT r.*, u.email AS owner, to_char(r.updated_at AT TIME ZONE 'UTC', 'YYYY-MM-DD\"T\"HH24:MI:SS\"Z\"') AS updated_iso FROM content_request r JOIN app_user u ON u.id = r.owner_id WHERE r.id = ?", id);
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
            d.put("blocked", blocked(draftId));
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
        return HexFormat.of().formatHex(MessageDigest.getInstance("SHA-256").digest(s.getBytes(StandardCharsets.UTF_8)));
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

    private static String text(JsonNode n, String f) { return n.path(f).isNull() ? "" : n.path(f).asText("").trim(); }
    private static String nz(String s) { return s == null ? "" : s.trim(); }
    private static String cap(String s, int n) { return s.length() > n ? s.substring(0, n) : s; }
}
