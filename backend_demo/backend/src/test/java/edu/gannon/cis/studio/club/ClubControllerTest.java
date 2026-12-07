package edu.gannon.cis.studio.club;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.AuditLog;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class ClubControllerTest {
    private static ClubController.ClubBody club(String name, String category, String description, String email, String website) {
        return new ClubController.ClubBody(name, category, description, " Thursdays 6 PM ", "Zurn 101", email, website, null, null);
    }
    private static int status(ClubController.ClubBody b) { return assertThrows(ApiException.class, () -> ClubController.validate(b)).status(); }

    @Test void acceptsAGoodClubAndTrimsIt() {
        var c = ClubController.validate(club("  Chess Club ", "OTHER", " Weekly games. ", "chess@gannon.edu", "https://example.edu/chess"));
        assertEquals("Chess Club", c.name()); assertEquals("other", c.category()); assertEquals("Weekly games.", c.description());
        assertEquals("Thursdays 6 PM", c.meets()); assertEquals("official", c.source()); assertTrue(c.active());
    }

    @Test void contactAndWebsiteAreOptional() {
        var c = ClubController.validate(club("Chess Club", "other", "Weekly games.", "", null));
        assertNull(c.email()); assertNull(c.website());
    }

    @Test void rejectsBadInputWithAClearStatus() {
        assertEquals(400, status(club("", "tech", "x", null, null)));
        assertEquals(400, status(club("A", "tech", "x", null, null)));
        assertEquals(400, status(club("x".repeat(81), "tech", "x", null, null)));
        assertEquals(400, status(club("Chess", "party", "x", null, null)));
        assertEquals(400, status(club("Chess", "tech", "", null, null)));
        assertEquals(400, status(club("Chess", "tech", "d".repeat(501), null, null)));
        assertEquals(400, status(club("Chess", "tech", "x", "not-an-email", null)));
        assertEquals(400, status(club("Chess", "tech", "x", null, "javascript:alert(1)")));
        assertEquals(400, status(club("Chess", "tech", "x", null, "ftp://example.edu")));
    }

    @Test void onlyAnAdminCanChangeClubs() {
        var c = new ClubController(mock(JdbcTemplate.class), mock(AuditLog.class));
        var faculty = new Session(1, "faculty@gannon.edu", "Dr. Ellis", "FACULTY");
        var b = club("Chess Club", "other", "Weekly games.", null, null);
        assertEquals(403, assertThrows(ApiException.class, () -> c.add(faculty, b)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.update(faculty, 1, b)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.retire(faculty, 1)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.adminList(faculty)).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.add(null, b)).status());
    }
}
