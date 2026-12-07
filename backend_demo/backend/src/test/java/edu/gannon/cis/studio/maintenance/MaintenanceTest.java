package edu.gannon.cis.studio.maintenance;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import edu.gannon.cis.studio.config.StudioProperties;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

class MaintenanceTest {
    @Test void retentionNeverDeletesMoreRecentThanThirtyDays() {
        assertEquals(30, RetentionJob.effective(1));
        assertEquals(30, RetentionJob.effective(29));
        assertEquals(365, RetentionJob.effective(365));
        assertEquals(0, RetentionJob.effective(0), "0 turns the clean-up off");
        assertEquals(0, RetentionJob.effective(-5));
    }

    @Test void retentionDeletesOldRowsUsingTheConfiguredDays() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        when(db.update(anyString(), eq(365))).thenReturn(7);
        when(db.update(anyString(), eq(90))).thenReturn(3);
        Map<String, Integer> removed = new RetentionJob(db, 365, 90).purge();
        assertEquals(7, removed.get("audit_log")); assertEquals(3, removed.get("claude_call"));
        verify(db).update("DELETE FROM audit_log WHERE created_at < now() - make_interval(days => ?)", 365);
    }

    @Test void retentionCanBeTurnedOff() {
        JdbcTemplate db = mock(JdbcTemplate.class);
        assertEquals(Map.of("audit_log", 0, "claude_call", 0), new RetentionJob(db, 0, 0).purge());
        verify(db, never()).update(anyString(), org.mockito.ArgumentMatchers.<Object[]>any());
    }

    private static StudioProperties props(String password, String... cors) {
        return new StudioProperties("uploads", List.of(cors), List.of(new StudioProperties.SeedUser("a@x.edu", "A", "ADMIN", password, null)));
    }

    @Test void warnsLoudlyWhenDemoPasswordsAreReachableFromTheNetwork() {
        var w = new StartupChecks(props("ChangeMe-Admin1", "http://localhost:5173"), "0.0.0.0", "key").warnings();
        assertEquals(1, w.size()); assertTrue(w.get(0).startsWith("SECURITY"));
    }

    @Test void onlyANoteForDemoPasswordsOnLoopback() {
        var w = new StartupChecks(props("ChangeMe-Admin1", "http://localhost:5173"), "127.0.0.1", "key").warnings();
        assertEquals(1, w.size()); assertTrue(w.get(0).startsWith("Note"));
    }

    @Test void warnsAboutWildcardCorsAndMissingKeyButNotAboutStrongPasswords() {
        var w = new StartupChecks(props("a-long-private-password", "*"), "127.0.0.1", "").warnings();
        assertEquals(2, w.size());
        assertTrue(w.stream().anyMatch(x -> x.contains("CORS")) && w.stream().anyMatch(x -> x.contains("API key")));
    }
}
