package edu.gannon.cis.studio.calendar;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.List;
import java.util.Map;

/** Writes calendar entries as an iCalendar (.ics) file, so a student can add the academic calendar to Google, Apple or Outlook. */
final class Ics {
    private Ics() {}

    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("yyyyMMdd");
    private static final DateTimeFormatter STAMP = DateTimeFormatter.ofPattern("yyyyMMdd'T'HHmmss'Z'").withZone(ZoneOffset.UTC);

    static String build(List<Map<String, Object>> events, Instant now) {
        StringBuilder s = new StringBuilder();
        line(s, "BEGIN:VCALENDAR"); line(s, "VERSION:2.0"); line(s, "PRODID:-//Gannon University CIS//Academic Calendar//EN");
        line(s, "CALSCALE:GREGORIAN"); line(s, "METHOD:PUBLISH"); line(s, "X-WR-CALNAME:Gannon CIS Academic Calendar");
        for (Map<String, Object> e : events) {
            LocalDate start = LocalDate.parse((String) e.get("start"));
            LocalDate last = e.get("end") == null ? start : LocalDate.parse((String) e.get("end"));
            String note = e.get("description") == null ? "" : (String) e.get("description");
            if ("sample".equals(e.get("source"))) note = (note.isEmpty() ? "" : note + " ") + "(Sample date: confirm with the registrar.)";
            line(s, "BEGIN:VEVENT");
            line(s, "UID:academic-" + e.get("id") + "@cis.gannon.edu");
            line(s, "DTSTAMP:" + STAMP.format(now));
            line(s, "DTSTART;VALUE=DATE:" + DAY.format(start));
            line(s, "DTEND;VALUE=DATE:" + DAY.format(last.plusDays(1)));   // an all-day end date is exclusive
            line(s, "SUMMARY:" + escape((String) e.get("title")));
            if (!note.isEmpty()) line(s, "DESCRIPTION:" + escape(note));
            line(s, "CATEGORIES:" + escape((String) e.get("category")).toUpperCase());
            line(s, "TRANSP:TRANSPARENT");
            line(s, "END:VEVENT");
        }
        line(s, "END:VCALENDAR");
        return s.toString();
    }

    static String escape(String t) {
        return t == null ? "" : t.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\r", "").replace("\n", "\\n");
    }

    /** Lines end in CRLF and are folded at 75 bytes, as the iCalendar format requires. */
    private static void line(StringBuilder out, String text) {
        byte[] bytes = text.getBytes(StandardCharsets.UTF_8);
        if (bytes.length <= 75) { out.append(text).append("\r\n"); return; }
        StringBuilder cur = new StringBuilder(); int size = 0, limit = 75;
        for (int i = 0; i < text.length(); ) {
            int cp = text.codePointAt(i), n = new String(Character.toChars(cp)).getBytes(StandardCharsets.UTF_8).length;
            if (size + n > limit) { out.append(cur).append("\r\n "); cur.setLength(0); size = 0; limit = 74; }
            cur.appendCodePoint(cp); size += n; i += Character.charCount(cp);
        }
        out.append(cur).append("\r\n");
    }
}
