package edu.gannon.cis.studio.request;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

import com.fasterxml.jackson.databind.ObjectMapper;
import edu.gannon.cis.studio.ai.ClaudeClient;
import edu.gannon.cis.studio.ai.ClaudeRateLimiter;
import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.document.FileStorage;
import edu.gannon.cis.studio.document.OfficeTextReader;
import edu.gannon.cis.studio.document.PdfReader;
import edu.gannon.cis.studio.factcheck.FactChecker;
import edu.gannon.cis.studio.security.AuditLog;
import edu.gannon.cis.studio.security.Redactor;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

/** Approval rules that must hold even if the URL-level role check were ever misconfigured. */
class ApprovalRulesTest {
    private JdbcTemplate db;
    private RequestService svc;
    private final Session faculty = new Session(1, "faculty@gannon.edu", "Dr. Ellis", "FACULTY");
    private final Session approver = new Session(2, "approver@gannon.edu", "Approver", "APPROVER");

    @BeforeEach void setUp() {
        db = mock(JdbcTemplate.class);
        svc = new RequestService(db, new ObjectMapper(), mock(FileStorage.class), mock(PdfReader.class), mock(OfficeTextReader.class),
            new Redactor(), mock(ClaudeClient.class), mock(ClaudeRateLimiter.class), new FactChecker(new Redactor()), mock(AuditLog.class),
            mock(edu.gannon.cis.studio.document.VirusScanner.class), mock(edu.gannon.cis.studio.notify.NotificationService.class),
            mock(edu.gannon.cis.studio.template.TemplateService.class));
    }

    private void requestInState(String status, long ownerId) {
        when(db.queryForList(startsWith("SELECT * FROM content_request"), eq(10L)))
            .thenReturn(List.of(Map.of("id", 10L, "status", status, "owner_id", ownerId)));
    }

    @Test void facultyCannotApprove() {
        requestInState("In review", 1);
        assertEquals(403, assertThrows(ApiException.class, () -> svc.approve(faculty, 10, "ok")).status());
    }

    @Test void facultyCannotSendBack() {
        requestInState("In review", 1);
        assertEquals(403, assertThrows(ApiException.class, () -> svc.sendBack(faculty, 10, "no")).status());
    }

    @Test void approverCannotApproveTheirOwnRequest() {
        requestInState("In review", 2);
        var e = assertThrows(ApiException.class, () -> svc.approve(approver, 10, "ok"));
        assertEquals(403, e.status());
    }

    @Test void onlyInReviewDraftsCanBeApproved() {
        requestInState("Draft", 1);
        assertEquals(409, assertThrows(ApiException.class, () -> svc.approve(approver, 10, "ok")).status());
    }
}
