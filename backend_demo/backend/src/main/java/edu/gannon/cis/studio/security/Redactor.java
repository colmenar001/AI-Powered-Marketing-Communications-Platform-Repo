package edu.gannon.cis.studio.security;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Removes student data from document text BEFORE anything is sent to the Claude API (FERPA).
 * The full design replaces this with Microsoft Presidio; these patterns cover the demo cases (IDs, email, phone, SSN, date of birth, GPA, grades).
 * Phone numbers are removed from the text sent to Claude but do not block an article, because a department contact number is legitimate.
 */
@Component
public class Redactor {
    public record Result(String text, int removed, List<String> kinds) {}

    private record Rule(String kind, Pattern pattern, String replacement) {}

    private static final List<Rule> RULES = List.of(
        new Rule("student ID", Pattern.compile("(?i)\\bstudent\\s*(?:ID|number|no\\.?)\\s*[:#]?\\s*[A-Z]?\\d{6,9}\\b"), "[student ID removed]"),
        new Rule("student ID", Pattern.compile("\\bG\\d{8}\\b"), "[student ID removed]"),
        new Rule("email", Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"), "[email removed]"),
        new Rule("SSN", Pattern.compile("\\b\\d{3}-\\d{2}-\\d{4}\\b"), "[SSN removed]"),
        new Rule("date of birth", Pattern.compile("(?i)\\b(?:DOB|date\\s+of\\s+birth|born)\\s*[:on]*\\s*(?:\\d{1,2}[/-]\\d{1,2}[/-]\\d{2,4}|[A-Z][a-z]+\\s+\\d{1,2},?\\s+\\d{4})"), "[date of birth removed]"),
        new Rule("phone number", Pattern.compile("(?<!\\d)(?:\\+?1[\\s.-]?)?\\(?\\d{3}\\)?[\\s.-]\\d{3}[\\s.-]\\d{4}(?!\\d)"), "[phone removed]"),
        new Rule("GPA", Pattern.compile("(?i)\\bGPA\\s*(?:of|:)?\\s*\\d\\.\\d{1,2}\\b"), "[GPA removed]"),
        new Rule("grade", Pattern.compile("(?i)\\b(?:final\\s+)?grade\\s*(?:of|:)\\s*[A-F][+-]?(?=\\W|$)"), "[grade removed]")
    );

    public Result scrub(String text) {
        String out = text == null ? "" : text;
        int removed = 0;
        List<String> kinds = new ArrayList<>();
        for (Rule r : RULES) {
            Matcher m = r.pattern().matcher(out);
            int count = 0;
            while (m.find()) count++;
            if (count > 0) {
                out = r.pattern().matcher(out).replaceAll(r.replacement());
                removed += count;
                kinds.add(count + " " + r.kind() + (count > 1 ? "s" : ""));
            }
        }
        return new Result(out, removed, kinds);
    }

    private static final Pattern EMAIL = Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}");
    private static final Pattern INVITES_CONTACT = Pattern.compile("(?i)\\b(apply|application|contact|questions|rsvp|register|sign\\s*up|send|e-?mail|interested|information)\\b");

    /**
     * The address a posting asks readers to write to ("Email your resume to ..."), or null. Student addresses never count.
     * It is found here on the server so it can go in the post without ever being sent to the AI.
     */
    public static String contactEmail(String text) {
        if (text == null) return null;
        Matcher m = EMAIL.matcher(text);
        while (m.find()) {
            String domain = m.group().substring(m.group().indexOf('@') + 1).toLowerCase(java.util.Locale.ROOT);
            if (domain.contains("student") || domain.contains("knights")) continue;
            if (INVITES_CONTACT.matcher(text.substring(Math.max(0, m.start() - 160), m.start())).find()) return m.group();
        }
        return null;
    }

    /** True if text still contains something that looks like student data. */
    public boolean hasStudentData(String text) {
        return RULES.stream().anyMatch(r -> !r.kind().equals("email") && !r.kind().equals("phone number") && r.pattern().matcher(text == null ? "" : text).find());
    }
}
