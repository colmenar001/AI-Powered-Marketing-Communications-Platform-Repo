package edu.gannon.cis.studio.catalog;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.security.AuditLog;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** Templates, departments and the knowledge base are Admin-only even if the URL rule were misconfigured. */
class AdminOnlyTest {
    private final CatalogController c = new CatalogController(mock(JdbcTemplate.class), mock(AuditLog.class));
    private final Session faculty = new Session(1, "faculty@gannon.edu", "Dr. Ellis", "FACULTY");
    private final Session approver = new Session(2, "approver@gannon.edu", "Approver", "APPROVER");

    @Test void facultyCannotAddATemplate() {
        assertEquals(403, assertThrows(ApiException.class, () -> c.addTemplate(faculty, new CatalogController.TemplateBody("X", "website", 1200, 630, null, null, null, null, null, null, null, null))).status());
    }

    @Test void approverCannotEditTheKnowledgeBase() {
        assertEquals(403, assertThrows(ApiException.class, () -> c.addKb(approver, new CatalogController.KbBody("h", "t", "all", "c", null, null))).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.deleteKb(approver, 5)).status());
    }

    @Test void facultyCannotAddADepartment() {
        assertEquals(403, assertThrows(ApiException.class, () -> c.addDepartment(faculty, new CatalogController.DepartmentBody("ENG", "Engineering"))).status());
    }
}
