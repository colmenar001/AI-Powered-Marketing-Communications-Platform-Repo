package edu.gannon.cis.studio.graphics;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.StandardCopyOption;
import java.util.Map;

/**
 * Writes a finished post (the PNG and a caption text file) into a folder, normally the Downloads folder of the
 * computer that runs the server. File names are built here from the numeric request id only, so a caller
 * cannot choose a path or overwrite anything else.
 */
public final class LocalDownloads {
    private LocalDownloads() {}

    /** The caption exactly as it is pasted into Instagram: first line, story, blank line, hashtags. */
    public static String caption(String summary, String body, String hashtags) {
        StringBuilder sb = new StringBuilder();
        for (String part : new String[] {summary, body}) {
            if (part != null && !part.isBlank()) { if (!sb.isEmpty()) sb.append("\n\n"); sb.append(part.trim()); }
        }
        if (hashtags != null && !hashtags.isBlank()) { if (!sb.isEmpty()) sb.append("\n\n"); sb.append(hashtags.trim()); }
        return sb.toString();
    }

    /** Returns the two saved paths. The folder must already exist; it is never created. */
    public static Map<String, String> save(Path dir, long requestId, byte[] png, String caption) throws IOException {
        if (dir == null || !Files.isDirectory(dir)) throw new IOException("The folder " + dir + " does not exist on the server computer.");
        Path image = dir.resolve("instagram-post-" + requestId + ".png");
        Path text = dir.resolve("instagram-caption-" + requestId + ".txt");
        write(image, png);
        write(text, caption.getBytes(StandardCharsets.UTF_8));
        return Map.of("image", image.toString(), "caption", text.toString());
    }

    private static void write(Path target, byte[] bytes) throws IOException {
        Path tmp = Files.createTempFile(target.getParent(), ".instagram-", ".part");
        try { Files.write(tmp, bytes); Files.move(tmp, target, StandardCopyOption.REPLACE_EXISTING); }
        finally { Files.deleteIfExists(tmp); }
    }
}
