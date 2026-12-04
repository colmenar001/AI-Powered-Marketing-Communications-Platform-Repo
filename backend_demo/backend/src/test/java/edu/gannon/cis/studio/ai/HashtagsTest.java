package edu.gannon.cis.studio.ai;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class HashtagsTest {
    @Test void keepsGoodTagsAndAddsAHashToBareWords() {
        assertEquals("#AI #EdgeComputing #Research #GannonUniversity", Hashtags.normalize("#AI EdgeComputing #Research", "CIS"));
    }

    @Test void emptyReplyStillGivesFourDefaultTags() {
        String out = Hashtags.normalize(null, "CIS");
        assertEquals(4, out.split(" ").length);
        assertTrue(out.startsWith("#GannonUniversity #CIS"));
    }

    @Test void dropsNumbersPunctuationAndDuplicates() {
        String out = Hashtags.normalize("#68 #AI #ai #Edge-AI, #100%", "CIS");
        assertFalse(out.contains("#68"));
        assertFalse(out.contains("#100"));
        assertTrue(out.contains("#EdgeAI"));
        assertEquals(1, java.util.Arrays.stream(out.split(" ")).filter(t -> t.equalsIgnoreCase("#AI")).count());
    }

    @Test void neverMoreThanEightTags() {
        assertEquals(8, Hashtags.normalize("#a1 #b2 #c3 #d4 #e5 #f6 #g7 #h8 #i9 #j0", "CIS").split(" ").length);
    }
}
