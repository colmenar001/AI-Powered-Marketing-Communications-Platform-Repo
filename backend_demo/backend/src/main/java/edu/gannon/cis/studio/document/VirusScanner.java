package edu.gannon.cis.studio.document;

import java.io.DataOutputStream;
import java.io.IOException;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Scans every upload with ClamAV by streaming the bytes to the clamd daemon (INSTREAM command).
 * Nothing is written to disk by the scanner and no file leaves the Mac mini.
 * Result: CLEAN, INFECTED (with the signature name) or UNAVAILABLE (clamd could not be reached).
 */
@Component
public class VirusScanner {
    public enum Status { CLEAN, INFECTED, UNAVAILABLE }
    public record Result(Status status, String detail) {}

    private static final Logger log = LoggerFactory.getLogger(VirusScanner.class);
    private final String host;
    private final int port;
    private final boolean enabled;

    public VirusScanner(@Value("${studio.clamav.host:localhost}") String host,
                        @Value("${studio.clamav.port:3310}") int port,
                        @Value("${studio.clamav.enabled:true}") boolean enabled) {
        this.host = host; this.port = port; this.enabled = enabled;
    }

    public Result scan(byte[] bytes) {
        if (!enabled) return new Result(Status.UNAVAILABLE, "ClamAV scanning is turned off");
        // clamd listens on 127.0.0.1 only, so this traffic never leaves the Mac mini and TLS adds nothing.
        // nosemgrep: java.lang.security.audit.crypto.unencrypted-socket.unencrypted-socket
        try (Socket s = new Socket()) {
            s.connect(new InetSocketAddress(host, port), 3000);
            s.setSoTimeout(30_000);
            var out = new DataOutputStream(s.getOutputStream());
            out.write("zINSTREAM\0".getBytes(StandardCharsets.US_ASCII));
            for (int off = 0; off < bytes.length; off += 64 * 1024) {
                int len = Math.min(64 * 1024, bytes.length - off);
                out.writeInt(len);
                out.write(bytes, off, len);
            }
            out.writeInt(0);
            out.flush();
            String reply = new String(s.getInputStream().readAllBytes(), StandardCharsets.US_ASCII).replace("\0", "").trim();
            return parse(reply);
        } catch (IOException e) {
            log.warn("[ClamAV] could not scan: {}", e.getMessage());
            return new Result(Status.UNAVAILABLE, "ClamAV is not reachable on " + host + ":" + port);
        }
    }

    static Result parse(String reply) {
        if (reply.endsWith("OK")) return new Result(Status.CLEAN, "clean");
        if (reply.endsWith("FOUND")) return new Result(Status.INFECTED, reply.replaceFirst("^stream:\\s*", "").replaceFirst("\\s*FOUND$", ""));
        return new Result(Status.UNAVAILABLE, "ClamAV answered: " + reply);
    }
}
