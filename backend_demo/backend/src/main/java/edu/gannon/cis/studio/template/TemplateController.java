package edu.gannon.cis.studio.template;

import edu.gannon.cis.studio.auth.Session;
import java.util.List;
import java.util.Map;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * What faculty use: generated suggestions in the wizard (step 2) and the graphic editor on the request page.
 * Access rules are in TemplateService: anyone signed in can see the options; only the owner edits, and only while the
 * post is in review with them; approvers and admins of the same department can view.
 */
@RestController
@RequestMapping("/api")
public class TemplateController {
    private final TemplateService templates;

    public TemplateController(TemplateService templates) { this.templates = templates; }

    @GetMapping("/template-options")
    public Map<String, Object> options() throws Exception { return templates.options(); }

    @GetMapping("/layouts/suggest")
    public List<Map<String, Object>> suggest(@AuthenticationPrincipal Session user, @RequestParam String channel,
                                             @RequestParam(required = false) String contentType, @RequestParam(required = false) String audience,
                                             @RequestParam(required = false) String goal, @RequestParam(defaultValue = "1") int photoCount,
                                             @RequestParam(required = false) String headline) throws Exception {
        return templates.suggest(user, channel, contentType, audience, goal, photoCount, headline);
    }

    @GetMapping("/requests/{id}/design")
    public Map<String, Object> design(@AuthenticationPrincipal Session user, @PathVariable long id,
                                      @RequestParam(defaultValue = "false") boolean reset) throws Exception {
        return templates.getDesign(user, id, reset);
    }

    @GetMapping("/requests/{id}/design/variant")
    public Map<String, Object> variant(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestParam int photoCount,
                                       @RequestParam(required = false) String family) throws Exception {
        return templates.variant(user, id, photoCount, family);
    }

    @PutMapping("/requests/{id}/design")
    public Map<String, Object> save(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestBody Map<String, Object> document) throws Exception {
        return templates.save(user, id, document);
    }

    @PostMapping(value = "/requests/{id}/design/photos", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> addPhoto(@AuthenticationPrincipal Session user, @PathVariable long id, @RequestPart("file") MultipartFile file) throws Exception {
        return templates.addPhoto(user, id, file);
    }

    @GetMapping("/assets/{id}")
    public ResponseEntity<byte[]> asset(@AuthenticationPrincipal Session user, @PathVariable long id) throws Exception {
        byte[] bytes = templates.assetBytes(user, id);
        boolean png = bytes.length > 3 && (bytes[0] & 0xFF) == 0x89 && bytes[1] == 'P';
        return ResponseEntity.ok().contentType(png ? MediaType.IMAGE_PNG : MediaType.IMAGE_JPEG)
            .header("Cache-Control", "private, max-age=3600").header("X-Content-Type-Options", "nosniff").body(bytes);
    }
}
