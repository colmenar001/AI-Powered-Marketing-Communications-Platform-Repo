
package edu.gannon.cis.studio.request;

import edu.gannon.cis.studio.auth.Session;
import java.util.List;
import java.util.Map;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/** The endpoints the dashboard calls. Every one needs a signed-in user (see SecurityConfig). */
@RestController
@RequestMapping("/api")
public class RequestController {
    public record FactsBody(List<RequestService.FactIn> facts) {}
    public record CommentBody(String comment) {}
    public record DateBody(String date) {}

    private final RequestService service;

    public RequestController(RequestService service) { this.service = service; }

    @GetMapping("/requests")
    public List<Map<String, Object>> list(@AuthenticationPrincipal Session user) throws Exception { return service.list(user); }

    @GetMapping("/requests/{id}")
    public Map<String, Object> get(@AuthenticationPrincipal Session user, @PathVariable long id) throws Exception { return service.get(user, id); }

    /** Step 4: multipart upload. Part "meta" is JSON (answers, channels, template, headline); part "files" is the PDF and photo. */
    @PostMapping(value = "/requests", consumes = "multipart/form-data")
    public Map<String, Object> create(@AuthenticationPrincipal Session user,
                                      @RequestPart("meta") RequestService.Meta meta,
                                      @RequestPart(value = "files", required = false) List<MultipartFile> files) throws Exception {
        return service.create(user, meta, files);
    }

    @DeleteMapping("/requests/{id}")
    public void discard(@AuthenticationPrincipal Session user, @PathVariable long id) throws Exception { service.discard(user, id); }

    @PostMapping("/requests/{id}/generate")
    public Map<String, Object> generate(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody FactsBody body) throws Exception {
        return service.generate(user, id, body.facts());
    }

    @PutMapping("/requests/{id}/draft")
    public Map<String, Object> saveDraft(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody RequestService.ArticleIn body) throws Exception {
        return service.saveDraft(user, id, body);
    }

    @PostMapping("/requests/{id}/submit")
    public Map<String, Object> submit(@AuthenticationPrincipal Session user, @PathVariable long id) throws Exception { return service.submit(user, id); }

    @PostMapping("/requests/{id}/approve")
    public Map<String, Object> approve(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody(required = false) CommentBody body) throws Exception {
        return service.approve(user, id, body == null ? null : body.comment());
    }

    @PostMapping("/requests/{id}/send-back")
    public Map<String, Object> sendBack(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody(required = false) CommentBody body) throws Exception {
        return service.sendBack(user, id, body == null ? null : body.comment());
    }

    @PostMapping("/requests/{id}/publish")
    public Map<String, Object> publish(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody(required = false) DateBody body) throws Exception {
        return service.publish(user, id, body == null ? null : body.date());
    }

    /** Publication tracker suggestions: not built in the demo, so the list is empty. */
    @GetMapping("/suggestions")
    public List<Object> suggestions() { return List.of(); }
}
