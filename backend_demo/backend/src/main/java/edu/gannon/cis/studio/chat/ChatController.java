package edu.gannon.cis.studio.chat;

import edu.gannon.cis.studio.ai.ClaudeClient;
import edu.gannon.cis.studio.ai.ClaudeRateLimiter;
import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.chat.AdvisorPrompts.Entry;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.Redactor;
import jakarta.servlet.http.HttpServletRequest;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * The advisor chatbot. Claude answers from the department knowledge base only.
 * The server picks which entries Claude may see, never the browser: /api/public/chat gets student and "all" entries
 * (no sign-in), /api/chat (signed in) also gets faculty entries. A faculty-only entry can therefore never reach a student,
 * whatever the student types.
 */
@RestController
@RequestMapping("/api")
public class ChatController {
    public record ChatBody(List<Map<String, String>> messages, String department) {}

    private static final Logger log = LoggerFactory.getLogger(ChatController.class);
    private static final int MAX_REPLY_TOKENS = 700;

    private final JdbcTemplate db;
    private final ClaudeClient claude;
    private final ClaudeRateLimiter limiter;
    private final Redactor redactor;

    public ChatController(JdbcTemplate db, ClaudeClient claude, ClaudeRateLimiter limiter, Redactor redactor) {
        this.db = db; this.claude = claude; this.limiter = limiter; this.redactor = redactor;
    }

    /** Students: no account. Limited per visitor address, so one person cannot use up the daily AI budget alone. */
    @PostMapping("/public/chat")
    public Map<String, Object> publicChat(@RequestBody ChatBody body, HttpServletRequest req) {
        return answer(body, "public:" + clientAddress(req), false);
    }

    /** Signed-in users also see faculty-only entries. */
    @PostMapping("/chat")
    public Map<String, Object> chat(@AuthenticationPrincipal Session user, @RequestBody ChatBody body) {
        return answer(body, user.email(), true);
    }

    private Map<String, Object> answer(ChatBody body, String who, boolean signedIn) {
        // Student data (IDs, emails, phone numbers, SSN, GPA, grades) is removed before anything is sent to Claude.
        var messages = AdvisorPrompts.cleanMessages(body == null ? null : body.messages()).stream()
            .map(m -> Map.of("role", m.get("role"), "content", redactor.scrub(m.get("content")).text())).toList();
        var dept = db.queryForList("SELECT id, name FROM department WHERE code = ?", body.department() == null || body.department().isBlank() ? "CIS" : body.department().trim().toUpperCase(Locale.ROOT));
        if (dept.isEmpty()) throw ApiException.notFound("That department was not found.");
        long deptId = ((Number) dept.get(0).get("id")).longValue();
        String deptName = (String) dept.get(0).get("name");

        limiter.acquire(who);
        String system = AdvisorPrompts.system(deptName, signedIn, entries(deptId, signedIn, messages));
        String reply = claude.chat(system, messages, MAX_REPLY_TOKENS);
        if (reply.isBlank()) throw new ApiException(502, "The assistant sent an empty answer. Try asking again.");
        log.info("[Advisor chat] {} asked, answer is {} characters", signedIn ? "signed-in user" : "student", reply.length());
        return Map.of("reply", reply);
    }

    /**
     * The whole knowledge base for the audience when it fits. Otherwise a relevant slice of it:
     * 1) the courses the person named, 2) courses that list those courses in their requirements (what they can take next),
     * 3) entries matching any word of the conversation. Looks at every question the person asked, not just the last one.
     */
    private List<Entry> entries(long deptId, boolean signedIn, List<Map<String, String>> messages) {
        String audience = signedIn ? "" : " AND audience IN ('student', 'all')";
        String cols = "SELECT category, heading, text, source FROM kb_chunk WHERE department_id = ?" + audience;
        List<Entry> all = map(db.queryForList(cols + " ORDER BY category, heading", deptId));
        if (all.stream().mapToInt(e -> e.text().length() + e.heading().length() + 40).sum() <= AdvisorPrompts.MAX_CONTEXT_CHARS) return all;

        java.util.LinkedHashMap<String, Entry> picked = new java.util.LinkedHashMap<>();
        List<String> codes = AdvisorPrompts.courseCodes(messages);
        if (!codes.isEmpty()) {
            String named = codes.stream().map(c -> "heading ILIKE ?").collect(java.util.stream.Collectors.joining(" OR "));
            Object[] named_args = java.util.stream.Stream.concat(java.util.stream.Stream.of((Object) deptId), codes.stream().map(c -> (Object) (c + " %"))).toArray();
            map(db.queryForList(cols + " AND (" + named + ") ORDER BY heading LIMIT 15", named_args)).forEach(e -> picked.putIfAbsent(e.heading(), e));
            String mention = codes.stream().map(c -> "text ILIKE ?").collect(java.util.stream.Collectors.joining(" OR "));
            Object[] mention_args = java.util.stream.Stream.concat(java.util.stream.Stream.of((Object) deptId), codes.stream().map(c -> (Object) ("%" + c + "%"))).toArray();
            map(db.queryForList(cols + " AND (" + mention + ") ORDER BY heading LIMIT 20", mention_args)).forEach(e -> picked.putIfAbsent(e.heading(), e));
        }
        String any = AdvisorPrompts.anyWordQuery(messages);
        if (!any.isBlank())
            map(db.queryForList(cols + " AND tsv @@ to_tsquery('english', ?) ORDER BY ts_rank(tsv, to_tsquery('english', ?)) DESC LIMIT 20", deptId, any, any))
                .forEach(e -> picked.putIfAbsent(e.heading(), e));

        List<Entry> out = new ArrayList<>();
        int chars = 0;
        for (Entry e : picked.values()) {
            chars += e.text().length() + e.heading().length() + 40;
            if (out.size() >= 40 || chars > AdvisorPrompts.MAX_CONTEXT_CHARS) break;
            out.add(e);
        }
        return out;
    }

    private static List<Entry> map(List<Map<String, Object>> rows) {
        List<Entry> out = new ArrayList<>();
        for (var r : rows) out.add(new Entry(String.valueOf(r.get("category")), String.valueOf(r.get("heading")), String.valueOf(r.get("text")), String.valueOf(r.get("source"))));
        return out;
    }

    /** Behind Caddy every request comes from 127.0.0.1, so the real visitor address is in X-Forwarded-For (set by Caddy). */
    private static String clientAddress(HttpServletRequest req) {
        String remote = req.getRemoteAddr();
        boolean proxy = "127.0.0.1".equals(remote) || "0:0:0:0:0:0:0:1".equals(remote) || "::1".equals(remote);
        String fwd = req.getHeader("X-Forwarded-For");
        if (proxy && fwd != null && !fwd.isBlank()) return fwd.split(",")[0].trim();
        return remote;
    }
}
