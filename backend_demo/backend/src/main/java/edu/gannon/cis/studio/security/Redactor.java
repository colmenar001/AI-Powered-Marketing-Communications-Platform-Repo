package edu.gannon.cis.studio.security;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.springframework.stereotype.Component;

/**
 * Removes student data from document text BEFORE anything is sent to the Claude API (FERPA).
 * The full design replaces this with Microsoft Presidio; these patterns cover the demo cases.
 */
@Component
public class Redactor {
    public record Result(String text, int removed, List<String> kinds) {}

    private record Rule(String kind, Pattern pattern, String replacement) {}

    private static final List<Rule> RULES = List.of(
        new Rule("student ID", Pattern.compile("(?i)\\bstudent\\s*(?:ID|number|no\\.?)\\s*[:#]?\\s*[A-Z]?\\d{6,9}\\b"), "[student ID removed]"),
        new Rule("student ID", Pattern.compile("\\bG\\d{8}\\b"), "[student ID removed]"),
        new Rule("email", Pattern.compile("[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}"), "[email removed]"),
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

    /** True if text still contains something that looks like student data. */
    public boolean hasStudentData(String text) {
        return RULES.stream().anyMatch(r -> !r.kind().equals("email") && r.pattern().matcher(text == null ? "" : text).find());
    }
}
