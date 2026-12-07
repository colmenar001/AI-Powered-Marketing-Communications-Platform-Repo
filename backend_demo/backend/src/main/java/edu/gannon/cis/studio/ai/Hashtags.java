package edu.gannon.cis.studio.ai;

import java.util.LinkedHashSet;
import java.util.Locale;
import java.util.Set;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Makes sure an Instagram post always ends with a clean hashtag line, whatever Claude returned:
 * every tag starts with #, has only letters and digits, is not a plain number, and there are 4 to 8 of them.
 * Tags Claude wrote come first; the Gannon defaults fill any gap. Tags are never invented from the facts.
 */
public final class Hashtags {
    private Hashtags() {}

    private static final int MIN = 4, MAX = 8;
    private static final Pattern WORD = Pattern.compile("[\\p{L}\\p{N}]+");

    public static String normalize(String raw, String departmentCode) {
        Set<String> tags = new LinkedHashSet<>();
        Set<String> seen = new LinkedHashSet<>();   // lower-case copies, so #AI and #ai count once
        if (raw != null) {
            for (String token : raw.split("[\\s,]+")) {
                Matcher m = WORD.matcher(token);
                StringBuilder word = new StringBuilder();
                while (m.find()) word.append(m.group());   // "#Edge-AI" becomes "EdgeAI"
                String w = word.toString();
                if (w.isEmpty() || w.chars().allMatch(Character::isDigit)) continue;
                if (seen.add(w.toLowerCase(Locale.ROOT))) tags.add("#" + w);
            }
        }
        String dept = departmentCode == null || departmentCode.isBlank() ? "CIS" : departmentCode.replaceAll("[^A-Za-z0-9]", "");
        for (String d : new String[] {"GannonUniversity", dept, "GannonCIS", "StudentSuccess"}) {
            if (tags.size() >= MIN) break;
            if (seen.add(d.toLowerCase(Locale.ROOT))) tags.add("#" + d);
        }
        return String.join(" ", tags.stream().limit(MAX).toList());
    }
}
