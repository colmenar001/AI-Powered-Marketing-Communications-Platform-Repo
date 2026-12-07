package edu.gannon.cis.studio.graphics;

import edu.gannon.cis.studio.auth.Session;
import edu.gannon.cis.studio.common.ApiException;
import edu.gannon.cis.studio.request.RequestService;
import jakarta.servlet.http.HttpServletRequest;
import java.io.IOException;
import java.net.InetAddress;
import java.nio.file.Path;
import java.util.Map;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * "Save to my Downloads folder": for the demo, where the server runs on the same computer as the browser.
 * It refuses any caller that is not on this computer (loopback), because it writes files on the server's disk.
 */
@RestController
public class LocalSaveController {
    private final JdbcTemplate db;
    private final RequestService requests;
    private final GraphicController graphics;
    private final Path dir;

    public LocalSaveController(JdbcTemplate db, RequestService requests, GraphicController graphics,
                               @Value("${studio.local-downloads:${user.home}/Downloads}") String dir) {
        this.db = db; this.requests = requests; this.graphics = graphics; this.dir = Path.of(dir);
    }

    /** Behind a proxy (Caddy) the connection is always loopback, so every forwarded address must be loopback too. */
    static boolean isThisComputer(String remote, String forwardedFor) throws IOException {
        if (!InetAddress.getByName(remote).isLoopbackAddress()) return false;
        if (forwardedFor == null) return true;
        for (String hop : forwardedFor.split(","))
            if (!InetAddress.getByName(hop.trim()).isLoopbackAddress()) return false;
        return true;
    }

    @PostMapping("/api/requests/{id}/save-to-downloads")
    public Map<String, String> save(@AuthenticationPrincipal Session user, @PathVariable long id, HttpServletRequest http) throws Exception {
        requests.get(user, id);   // 403/404 when this user may not see the request
        if (!isThisComputer(http.getRemoteAddr(), http.getHeader("X-Forwarded-For")))
            throw new ApiException(403, "Saving to the Downloads folder only works when the server runs on your own computer. Use the download buttons instead.");
        var rows = db.queryForList("SELECT summary, body, cta FROM draft WHERE request_id = ? ORDER BY version DESC LIMIT 1", id);
        if (rows.isEmpty()) throw ApiException.notFound("This request has no draft yet.");
        var d = rows.get(0);
        String caption = LocalDownloads.caption((String) d.get("summary"), (String) d.get("body"), (String) d.get("cta"));
        try {
            return LocalDownloads.save(dir, id, graphics.render(id), caption);
        } catch (IOException e) {
            throw new ApiException(500, "Could not save to " + dir + ": " + e.getMessage());
        }
    }
}
