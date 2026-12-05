package edu.gannon.cis.studio.template;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.document.FileStorage;
import edu.gannon.cis.studio.security.AuditLog;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** Layouts and the brand kit are Admin-only even if the URL rule in SecurityConfig were ever misconfigured. */
class LayoutAdminOnlyTest {
    private final LayoutAdminController c = new LayoutAdminController(mock(JdbcTemplate.class), new ObjectMapper(), mock(TemplateService.class),
        mock(AuditLog.class), mock(FileStorage.class));
    private final Session faculty = new Session(1, "faculty@gannon.edu", "Dr. Ellis", "FACULTY");
    private final Session approver = new Session(2, "approver@gannon.edu", "Approver", "APPROVER");

    @Test void facultyCannotAddOrEditALayout() {
        assertEquals(403, assertThrows(ApiException.class, () -> c.add(faculty, new LayoutAdminController.LayoutBody("X", "instagram_square", Map.of(), null))).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.update(faculty, 1, new LayoutAdminController.LayoutBody("X", null, null, null))).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.retire(faculty, 1)).status());
    }

    @Test void approverCannotChangeAssignmentsOrTheBrandKit() {
        assertEquals(403, assertThrows(ApiException.class, () -> c.assign(approver, 1, List.of(new LayoutAdminController.AssignmentBody(null, null, 100)))).status());
        assertEquals(403, assertThrows(ApiException.class, () -> c.saveBrandKit(approver, new LayoutAdminController.BrandKitBody(Map.of("primary", "#000000"), null))).status());
    }
}
