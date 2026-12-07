package edu.gannon.cis.studio.report;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class ReportControllerTest {
    private final ReportController c = new ReportController(mock(JdbcTemplate.class));

    @Test void facultyCannotOpenReports() {
        assertEquals(403, assertThrows(ApiException.class, () -> c.summary(new Session(1, "faculty@gannon.edu", "Dr. Ellis", "FACULTY"))).status());
    }

    @Test void signedOutCannotOpenReports() {
        assertEquals(403, assertThrows(ApiException.class, () -> c.summary(null)).status());
    }
}
