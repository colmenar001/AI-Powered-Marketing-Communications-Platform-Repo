package edu.gannon.cis.studio.request;

import static org.junit.jupiter.api.Assertions.*;

import edu.gannon.cis.studio.common.ApiException;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

/** Audience and destination rules added after the professor's feedback. */
class ProfessorFeedbackRulesTest {
    @Test void oneAudienceGivesOnePost() {
        assertEquals(List.of("Faculty and staff"), RequestService.audiencesOf(Map.of("audience", List.of("Faculty and staff"))));
    }

    @Test void severalAudiencesGiveSeveralPostsWithoutDuplicates() {
        var a = RequestService.audiencesOf(Map.of("audience", List.of("College students", "High school students", "College students")));
        assertEquals(List.of("College students", "High school students"), a);
    }

    @Test void aSingleStringAudienceStillWorks() {
        assertEquals(List.of("Parents"), RequestService.audiencesOf(Map.of("audience", "Parents")));
    }

    @Test void noAudienceMeansOneGeneralPost() {
        assertEquals(List.of(""), RequestService.audiencesOf(Map.of()));
    }

    @Test void moreThanThreeAudiencesAreRejected() {
        var e = assertThrows(ApiException.class, () -> RequestService.audiencesOf(Map.of("audience", List.of("a", "b", "c", "d"))));
        assertEquals(400, e.status());
    }

    @Test void veryLongAudienceTextIsCut() {
        assertEquals(60, RequestService.audiencesOf(Map.of("audience", List.of("x".repeat(500)))).get(0).length());
    }

    @Test void ownAccountsMeansPersonalAndEverythingElseIsOfficial() {
        assertEquals("personal", RequestService.destinationOf(Map.of("destination", "My own accounts")));
        assertEquals("official", RequestService.destinationOf(Map.of("destination", "Official pages")));
        assertEquals("official", RequestService.destinationOf(Map.of()));
    }
}
