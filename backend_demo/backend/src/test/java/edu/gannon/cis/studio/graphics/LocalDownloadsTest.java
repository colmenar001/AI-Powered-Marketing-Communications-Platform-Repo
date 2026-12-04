package edu.gannon.cis.studio.graphics;

import static org.junit.jupiter.api.Assertions.*;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;

class LocalDownloadsTest {
    @Test void captionIsFirstLineStoryThenHashtags() {
        assertEquals("Hook.\n\nStory.\n\n#CIS #AI", LocalDownloads.caption(" Hook. ", "Story.", " #CIS #AI "));
        assertEquals("Story.", LocalDownloads.caption("", "Story.", null));
    }

    @Test void savesTheImageAndTheCaptionWithFixedNames(@TempDir Path dir) throws Exception {
        var saved = LocalDownloads.save(dir, 42, new byte[] {1, 2, 3}, "Hello #CIS");
        assertEquals(dir.resolve("instagram-post-42.png").toString(), saved.get("image"));
        assertArrayEquals(new byte[] {1, 2, 3}, Files.readAllBytes(dir.resolve("instagram-post-42.png")));
        assertEquals("Hello #CIS", Files.readString(dir.resolve("instagram-caption-42.txt")));
        try (var left = Files.list(dir)) { assertEquals(2, left.count(), "no temp files left behind"); }
    }

    @Test void savingAgainReplacesTheOldFiles(@TempDir Path dir) throws Exception {
        LocalDownloads.save(dir, 5, new byte[] {1}, "old");
        LocalDownloads.save(dir, 5, new byte[] {9}, "new");
        assertEquals("new", Files.readString(dir.resolve("instagram-caption-5.txt")));
    }

    @Test void neverCreatesAMissingFolder(@TempDir Path dir) {
        assertThrows(IOException.class, () -> LocalDownloads.save(dir.resolve("nope"), 1, new byte[0], "x"));
    }
}
