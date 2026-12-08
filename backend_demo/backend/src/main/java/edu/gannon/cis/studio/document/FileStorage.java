package edu.gannon.cis.studio.document;

import edu.gannon.cis.studio.config.StudioProperties;
import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import org.springframework.stereotype.Component;
import org.springframework.util.FileSystemUtils;

/** Saves uploaded files under uploads/request-<id>/. Never inside the web folder. */
@Component
public class FileStorage {
    private final Path root;

    public FileStorage(StudioProperties props) {
        this.root = Path.of(props.uploadDir()).toAbsolutePath();
    }

    public Path save(long requestId, String fileName, byte[] bytes) throws IOException {
        String safe = fileName.replaceAll("[^A-Za-z0-9._-]", "_");
        Path dir = root.resolve("request-" + requestId);
        Files.createDirectories(dir);
        Path file = dir.resolve(safe).normalize();
        if (!file.startsWith(dir)) throw new IOException("Bad file name");
        Files.write(file, bytes);
        return file;
    }

    /** Removes a discarded request's files. */
    public void delete(long requestId) throws IOException {
        FileSystemUtils.deleteRecursively(root.resolve("request-" + requestId));
    }
}
