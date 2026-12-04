package edu.gannon.cis.studio.ai;

import static org.junit.jupiter.api.Assertions.*;

import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class PromptsAudienceTest {
    @Test void eachAudienceGetsItsOwnWritingGuide() {
        assertTrue(Prompts.audienceGuide("High school students").contains("no jargon"));
        assertTrue(Prompts.audienceGuide("Faculty and staff").contains("colleagues"));
        assertNotEquals(Prompts.audienceGuide("College students"), Prompts.audienceGuide("High school students"));
    }

    @Test void theUserPromptNamesTheAudienceAndFocus() {
        var p = Prompts.articleUser(Map.of("audience", List.of("High school students"), "focus", "Team Falcon parking app"),
            List.of(Map.of("key", "Title", "value", "Parking app")), List.of(), "text");
        assertTrue(p.contains("Audience: High school students"));
        assertTrue(p.contains("Team Falcon parking app"));
    }

    @Test void theDepartmentNameComesFromTheDatabaseRow() {
        var s = Prompts.articleSystem("ENG", "Engineering");
        assertTrue(s.contains("ENG News website"));
        assertTrue(s.contains("Engineering (ENG) Department"));
    }

    @Test void theOldNoArgumentPromptStillMeansCis() {
        assertTrue(Prompts.articleSystem().contains("Computer and Information Science (CIS) Department"));
    }

    @Test void instagramPromptForbidsInventedNumbers() {
        String p = Prompts.instagramSystem("CIS", "Computer and Information Science");
        assertTrue(p.contains("Do not write any percentage"));
        assertTrue(p.contains("no numbers at all"));
        assertTrue(p.contains("Instagram channel rules"));
    }
}
