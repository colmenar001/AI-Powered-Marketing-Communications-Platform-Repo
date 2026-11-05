package edu.gannon.cis.studio.factcheck;

import edu.gannon.cis.studio.security.Redactor;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * The check engine. Plain Java, no AI: numbers, dates, names and links in the article are matched
 * exactly against the confirmed facts and the PDF text, so a wrong date can never come out green.
 * Sentence colors: supported (green), unclear (yellow), contradicted (red), none (gray).
 */
@Component
public class FactChecker {

    public record Fact(String key, String value, String source) {}
    public record Article(String headline, String summary, String body, String cta, String altText) {}
    public record Result(List<Map<String, Object>> sentences, List<Map<String, Object>> checks, boolean blocked) {}

    private static final Pattern YEAR = Pattern.compile("\\b(19|20)\\d{2}\\b");
    private static final Pattern NUMBER = Pattern.compile("\\b\\d+(?:\\.\\d+)?%|\\b\\d{2,}(?:\\.\\d+)?\\b");
    /**
     * Any web address or bare domain: https://..., www.example.org, doi.org/10.1/x, something.example.com.
     * Not preceded by a letter, digit, @, dot or dash (so emails and "Ph.D." are not links).
     */
    private static final Pattern LINK = Pattern.compile(
        "(?<![\\w@.-])(?:https?://)?(?:[a-z0-9-]+\\.)+[a-z]{2,}(?::\\d+)?(?:/\\S*)?(?![\\w-])",
        Pattern.CASE_INSENSITIVE);
    private static final Pattern PERSON = Pattern.compile("\\bDr\\. [A-Z][a-z]+(?: [A-Z][a-z]+)?");
    private static final Pattern MONTH = Pattern.compile("(January|February|March|April|May|June|July|August|September|October|November|December)");

    private final Redactor redactor;

    public FactChecker(Redactor redactor) { this.redactor = redactor; }

    /** Split into sentences without breaking on "Dr." or on dots inside links and numbers. */
    public static List<String> sentences(String text) {
        String t = (text == null ? "" : text)
            .replaceAll("\\b(Dr|Mr|Ms|Mrs|Prof|St)\\.", "$1․")
            .replaceAll("\\.(?=\\S)", "․");
        List<String> out = new ArrayList<>();
        for (String s : t.split("(?<=[.!?])\\s+")) {
            String r = s.replace('․', '.').trim();
            if (!r.isEmpty()) out.add(r);
        }
        return out;
    }

    public Result check(Article a, List<Fact> facts, List<String> pages, String fileName) {
        List<Map<String, Object>> sentences = new ArrayList<>();
        int red = 0, yellow = 0;
        for (String s : sentences(a.body())) {
            Map<String, Object> r = checkSentence(s, facts, pages, fileName);
            if ("contradicted".equals(r.get("status"))) red++;
            if ("unclear".equals(r.get("status"))) yellow++;
            sentences.add(r);
        }
        List<Map<String, Object>> checks = new ArrayList<>();
        checks.add(check(red > 0 ? "block" : "ok", red > 0
            ? "Fact check: " + red + " sentence" + (red > 1 ? "s contradict" : " contradicts") + " your paper"
            : "Fact check: every factual sentence matches your paper"));
        if (yellow > 0) checks.add(check("warn", yellow + " general statement" + (yellow > 1 ? "s" : "") + " to double-check before you publish"));

        // The summary and call to action are checked too, but only for hard facts.
        for (var part : List.of(Map.entry("Summary", a.summary()), Map.entry("Call to action", a.cta()))) {
            Map<String, Object> r = checkSentence(part.getValue(), facts, pages, fileName);
            if ("contradicted".equals(r.get("status"))) checks.add(check("block", part.getKey() + ": " + r.get("source")));
        }

        int words = a.body().trim().isEmpty() ? 0 : a.body().trim().split("\\s+").length;
        checks.add(check(a.headline().length() <= 70 ? "ok" : "warn", "Headline " + a.headline().length() + " / 70 characters"));
        checks.add(check(a.summary().length() <= 200 ? "ok" : "warn", "Summary " + a.summary().length() + " / 200 characters"));
        checks.add(check(words >= 80 && words <= 400 ? "ok" : "warn", "Article length " + words + " words (80 to 400)"));

        String fullName = facts.stream().filter(f -> f.key().equals("Authors")).findFirst()
            .map(f -> { Matcher m = PERSON.matcher(f.value()); return m.find() ? m.group() : null; }).orElse(null);
        if (fullName != null) checks.add(check(a.body().contains(fullName) ? "ok" : "warn",
            "Gannon naming: \"" + fullName + "\" on first mention"));
        checks.add(check(a.body().contains("Gannon") ? "ok" : "warn", "Mentions Gannon University"));
        boolean alt = a.altText() != null && !a.altText().isBlank();
        checks.add(check(alt ? "ok" : "block", alt ? "Alt text added to the header image" : "The header image needs alt text"));
        boolean student = redactor.hasStudentData(a.headline() + " " + a.summary() + " " + a.body() + " " + a.cta());
        checks.add(check(student ? "block" : "ok", student ? "Student data found in the article" : "No student data found"));

        boolean blocked = checks.stream().anyMatch(c -> "block".equals(c.get("level")));
        return new Result(sentences, checks, blocked);
    }

    private Map<String, Object> checkSentence(String text, List<Fact> facts, List<String> pages, String fileName) {
        Map<String, Object> r = new LinkedHashMap<>();
        r.put("text", text);
        List<String> tokens = new ArrayList<>();
        List<String> kinds = new ArrayList<>();
        collect(LINK, text, "link", tokens, kinds);
        String rest = LINK.matcher(text).replaceAll(" ");          // digits inside a link are not dates or numbers
        collect(YEAR, rest, "year", tokens, kinds);
        Matcher n = NUMBER.matcher(rest);
        while (n.find()) if (!YEAR.matcher(n.group()).matches()) { tokens.add(n.group()); kinds.add("number"); }
        collect(PERSON, rest, "person", tokens, kinds);

        if (tokens.isEmpty()) {
            boolean general = text.split("\\s+").length >= 6;
            r.put("status", general ? "unclear" : "none");
            r.put("source", general ? "General statement. No exact source sentence; allowed as a warning; check it before you publish." : "Nothing to check.");
            return r;
        }

        String status = "supported", source = null;
        for (int i = 0; i < tokens.size(); i++) {
            String tok = tokens.get(i).replaceAll("[.,;)]+$", "");
            String kind = kinds.get(i);
            String needle = kind.equals("person") ? tok.substring(tok.lastIndexOf(' ') + 1) : tok;
            needle = needle.replaceFirst("(?i)^https?://", "").replaceFirst("(?i)^www\\.", "").replaceFirst("/+$", "");
            boolean exact = !kind.equals("link");
            Fact f = findFact(facts, needle, exact);
            if (f != null) { if (source == null) source = f.source() + ": \"" + f.value() + "\""; continue; }
            // Links are trusted only from the confirmed facts, never from the PDF text: an injected
            // link lives in the PDF itself, so finding it there must not turn it green.
            String cite = kind.equals("link") ? null : findInPages(pages, needle, fileName, exact);
            if (cite != null) { if (source == null) source = cite; continue; }
            if (kind.equals("person")) {
                if (status.equals("supported")) { status = "unclear"; source = "\"" + tok + "\" is not in your confirmed facts."; }
                continue;
            }
            status = "contradicted";
            Fact date = facts.stream().filter(x -> x.key().equals("Published") || x.key().equals("When")).findFirst().orElse(null);
            if (kind.equals("year") && date != null) {
                source = "Contradicted. Source says: \"" + date.value() + "\"";
                Matcher y = YEAR.matcher(date.value());
                if (y.find()) {
                    boolean hasMonth = MONTH.matcher(text).find();
                    Matcher mo = MONTH.matcher(date.value());
                    r.put("fix", Map.of("from", tok, "to", (!hasMonth && mo.find() ? mo.group() + " " : "") + y.group()));
                }
            } else if (kind.equals("link")) {
                source = "Contradicted. The link \"" + tok + "\" is not in your confirmed facts. Links must come from your confirmed facts.";
            } else {
                source = "Contradicted. \"" + tok + "\" is not in your confirmed facts or your document.";
            }
            break;
        }
        r.put("status", status);
        r.put("source", source == null ? "Confirmed key facts" : source);
        return r;
    }

    private static void collect(Pattern p, String text, String kind, List<String> tokens, List<String> kinds) {
        Matcher m = p.matcher(text);
        while (m.find()) { tokens.add(m.group()); kinds.add(kind); }
    }

    /** Where needle occurs in hay: as a whole word or number (exact) or anywhere (links). -1 if not found. */
    private static int indexOf(String hay, String needle, boolean exact) {
        String h = hay.toLowerCase(Locale.ROOT), n = needle.toLowerCase(Locale.ROOT);
        if (!exact) return h.indexOf(n);
        Matcher m = Pattern.compile("(?<![\\w.])" + Pattern.quote(n) + "(?![\\w%])").matcher(h);
        return m.find() ? m.start() : -1;
    }

    private static Fact findFact(List<Fact> facts, String needle, boolean exact) {
        return facts.stream().filter(f -> f.value() != null && indexOf(f.value(), needle, exact) >= 0).findFirst().orElse(null);
    }

    /** Finds the token in the PDF text and returns "file p.N: "...the sentence around it..."". */
    private static String findInPages(List<String> pages, String needle, String fileName, boolean exact) {
        for (int p = 0; p < pages.size(); p++) {
            String page = pages.get(p);
            int i = indexOf(page, needle, exact);
            if (i < 0) continue;
            int dot = page.lastIndexOf(". ", i);
            int a = Math.max(dot < 0 ? 0 : dot + 2, Math.max(0, i - 100));
            int b = page.indexOf(". ", i);
            b = b < 0 ? Math.min(page.length(), i + 100) : Math.min(b + 1, i + 140);
            String excerpt = page.substring(Math.min(a, i), b).replaceAll("\\s+", " ").trim();
            return fileName + ", page " + (p + 1) + ": \"" + excerpt + "\"";
        }
        return null;
    }

    private static Map<String, Object> check(String level, String label) {
        Map<String, Object> c = new LinkedHashMap<>();
        c.put("level", level);
        c.put("label", label);
        return c;
    }
}
