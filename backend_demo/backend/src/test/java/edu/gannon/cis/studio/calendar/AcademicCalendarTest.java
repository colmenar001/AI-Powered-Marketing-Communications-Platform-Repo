package edu.gannon.cis.studio.calendar;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.AuditLog;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class AcademicCalendarTest {
    private static AcademicCalendarController.EventBody body(String title, String category, String term, String start, String end) {
        return new AcademicCalendarController.EventBody(title, category, term, start, end, null, null, null);
    }
    private static int status(AcademicCalendarController.EventBody b) { return assertThrows(ApiException.class, () -> AcademicCalendarController.validate(b)).status(); }

    @Test void acceptsAGoodEntryAndTrimsIt() {
        var c = AcademicCalendarController.validate(body("  Fall classes begin ", "CLASSES", " Fall 2026 ", "2026-08-24", ""));
        assertEquals("Fall classes begin", c.title()); assertEquals("classes", c.category()); assertEquals("Fall 2026", c.term());
        assertNull(c.end()); assertEquals("official", c.source()); assertTrue(c.active());
    }

    @Test void aOneDayRangeBecomesASingleDay() {
        assertNull(AcademicCalendarController.validate(body("Exam", "exams", "Fall 2026", "2026-12-07", "2026-12-07")).end());
    }

    @Test void rejectsBadInputWithAClearStatus() {
        assertEquals(400, status(body("", "classes", "Fall 2026", "2026-08-24", null)));
        assertEquals(400, status(body("x".repeat(121), "classes", "Fall 2026", "2026-08-24", null)));
        assertEquals(400, status(body("Ok", "party", "Fall 2026", "2026-08-24", null)));
        assertEquals(400, status(body("Ok", "classes", "", "2026-08-24", null)));
        assertEquals(400, status(body("Ok", "classes", "Fall 2026", "24/08/2026", null)));
        assertEquals(400, status(body("Ok", "classes", "Fall 2026", null, null)));
        assertEquals(400, status(body("Ok", "break", "Fall 2026", "2026-11-29", "2026-11-25")));   // ends before it starts
        assertEquals(400, status(new AcademicCalendarController.EventBody("Ok", "classes", "Fall 2026", "2026-08-24", null, "d".repeat(501), null, null)));
        assertEquals(400, status(new AcademicCalendarController.EventBody("Ok", "classes", "Fall 2026", "2026-08-24", null, null, "rumor", null)));
    }

    @Test void onlyAnAdminCanChangeTheCalendar() {
        var c = new AcademicCalendarController(mock(JdbcTemplate.class), mock(AuditLog.class));
        var faculty = new Session(1, "faculty@gannon.edu", "Dr. Ellis", "FACULTY");
        var b = body("Ok", "classes", "Fall 2026", "2026-08-24", null);
        assertEquals(403, assertThrows(ApiException.class, () -> c.add(faculty, b)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.update(faculty, 1, b)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.delete(faculty, 1)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.adminList(faculty)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.add(null, b)).status());
    }

    private static final Instant NOW = Instant.parse("2026-12-04T10:00:00Z");

    @Test void icsHasTheRequiredStructureAndAnExclusiveEndDate() {
        String ics = Ics.build(List.of(
            Map.of("id", 1, "title", "Fall break", "category", "break", "start", "2026-10-12", "end", "2026-10-13", "source", "official"),
            new java.util.HashMap<>(Map.of("id", 2, "title", "Classes begin", "category", "classes", "start", "2026-08-24", "source", "sample"))), NOW);
        assertTrue(ics.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n"));
        assertTrue(ics.endsWith("END:VCALENDAR\r\n"));
        assertTrue(ics.contains("DTSTART;VALUE=DATE:20261012\r\nDTEND;VALUE=DATE:20261014\r\n"), "a two-day break ends the day after its last day");
        assertTrue(ics.contains("DTSTART;VALUE=DATE:20260824\r\nDTEND;VALUE=DATE:20260825\r\n"), "a single day lasts one day");
        assertTrue(ics.contains("UID:academic-1@cis.gannon.edu"));
        assertTrue(ics.contains("DTSTAMP:20261204T100000Z"));
        assertTrue(ics.contains("Sample date: confirm with the registrar."), "sample dates say so in the file too");
        assertFalse(ics.replace("\r\n", "").contains("\n"), "every line ends in CRLF");
    }

    @Test void icsEscapesSpecialCharactersAndFoldsLongLines() {
        String ics = Ics.build(List.of(Map.of("id", 3, "title", "Talk; Q&A, with \\ slash", "category", "event", "start", "2027-02-17", "source", "official",
            "description", "Meet employers, hear talks; ".repeat(8) + "é".repeat(40))), NOW);
        assertTrue(ics.contains("SUMMARY:Talk\\; Q&A\\, with \\\\ slash"));
        for (String line : ics.split("\r\n")) assertTrue(line.getBytes(StandardCharsets.UTF_8).length <= 75, "line over 75 bytes: " + line);
        // Unfolding (remove CRLF + space) must give back the full description.
        String flat = ics.replace("\r\n ", "");
        assertTrue(flat.contains("é".repeat(40)));
    }
}
