package edu.gannon.cis.studio.template;

import static org.junit.jupiter.api.Assertions.*;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.awt.image.BufferedImage;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;

/**
 * The template system's rules, without a database: every seeded layout x source type x audience x goal is generated,
 * rendered and checked; edits that break the layout are rejected; Add/Remove photo keeps the faculty member's work.
 * The seed file is written by tools/templates/build_seed.py (the same data as V16__template_seed.sql).
 */
class TemplateEngineTest {
    static Map<String, Object> seed;

    @BeforeAll static void load() throws Exception {
        try (InputStream in = TemplateEngineTest.class.getResourceAsStream("/template-seed.json")) {
            assertNotNull(in, "template-seed.json is missing: run python3 tools/templates/build_seed.py");
            seed = new ObjectMapper().readValue(new String(in.readAllBytes(), StandardCharsets.UTF_8), new TypeReference<LinkedHashMap<String, Object>>() {});
        }
    }

    static Map<String, Object> find(String list, String key, Object value) {
        for (Object o : J.list(seed, list)) { Map<String, Object> m = J.map(o); if (String.valueOf(value).equals(String.valueOf(m.get(key)))) return m; }
        throw new AssertionError(list + " has no " + key + "=" + value);
    }

    static final Map<String, Map<String, String>> CONTENT = new LinkedHashMap<>();
    static final Map<String, String> TYPE = new LinkedHashMap<>();
    static void content(String sourceType, String contentType, String... kv) {
        Map<String, String> m = new LinkedHashMap<>();
        for (int i = 0; i < kv.length; i += 2) m.put(kv[i], kv[i + 1]);
        CONTENT.put(sourceType, m); TYPE.put(sourceType, contentType);
    }
    static {
        content("event", "Event or talk", "draft:headline", "Hack the Lake returns", "fact:When", "Saturday, Feb. 6", "fact:Where", "Zurn Science Center");
        content("research_paper", "Lab or research opening", "draft:headline", "Smaller AI models, smarter edge devices",
            "fact:Main finding", "Compressed models kept 97% accuracy at a quarter of the size", "fact:Authors", "Dr. Jordan Ellis, M. Chen, R. Patel",
            "fact:Title", "Efficient Model Compression for Edge AI", "fact:Published", "October 2026");
        content("senior_design", "Industry-sponsored project", "draft:headline", "A parking app built by students, for students",
            "fact:Title", "ParkSmart Gannon", "fact:Authors", "Team Falcon: A. Rivera, J. Kim, S. Okafor");
        content("industry_talk", "Industry talk", "draft:headline", "How cloud teams ship safely at scale", "fact:Authors", "Priya Natarajan",
            "fact:When", "Thursday, March 12", "fact:Where", "Waldron Center, Room 219");
        content("course", "Course", "draft:headline", "New this spring: Applied Machine Learning", "fact:Title", "Applied Machine Learning");
        content("major_minor", "Major or minor", "draft:headline", "Cybersecurity: a major built for what's next", "fact:Title", "B.S. in Cybersecurity",
            "draft:summary", "Hands-on labs, a security operations center and real internships");
        content("achievement", "Achievement", "draft:headline", "Dr. Ellis named Teaching Innovator of the Year", "fact:Authors", "Dr. Jordan Ellis",
            "fact:Title", "Teaching Innovator of the Year", "fact:Published", "November 2026");
    }

    static final BufferedImage PHOTO = new BufferedImage(1600, 1200, BufferedImage.TYPE_INT_RGB);
    static final DesignRenderer.Images IMAGES = new DesignRenderer.Images() {
        public BufferedImage photo(long id) { return id >= 1 && id <= 3 ? PHOTO : null; }
        public BufferedImage logo(String ref) { return null; }
    };

    static Map<String, Object> build(Map<String, Object> layout, String sourceType, String audience, String goal, int photos) {
        List<Long> assets = new ArrayList<>();
        for (long i = 1; i <= photos; i++) assets.add(i);
        Map<String, Object> brand = J.map(J.map(J.list(seed, "brandKits").get(0)), "tokens");
        return TemplateResolver.build(new TemplateResolver.Inputs(find("formats", "code", layout.get("formatCode")),
            J.of("id", ((Number) layout.get("id")).longValue(), "version", 1, "family", layout.get("family"), "definition", layout.get("definition")),
            find("sourceTypes", "code", sourceType), find("audienceStyles", "code", audience), find("goals", "code", goal), brand,
            CONTENT.get(sourceType), TYPE.get(sourceType), assets));
    }

    static Map<String, Object> layout(String format, String family, int photos) {
        for (Object o : J.list(seed, "layouts")) {
            Map<String, Object> l = J.map(o);
            if (format.equals(l.get("formatCode")) && family.equals(l.get("family")) && photos == J.integer(l, "photoCount", -1)) return l;
        }
        throw new AssertionError("no layout " + format + " " + family + " " + photos);
    }

    // ---------------------------------------------------------------- the whole matrix
    @Test void seedHas24ValidLayouts() {
        List<Object> layouts = J.list(seed, "layouts");
        assertEquals(24, layouts.size());
        Map<String, Object> brand = J.map(J.map(J.list(seed, "brandKits").get(0)), "tokens");
        for (Object o : layouts) {
            Map<String, Object> l = J.map(o);
            Map<String, Object> grid = J.map(find("formats", "code", l.get("formatCode")), "grid");
            assertEquals(List.of(), DesignValidator.validateDefinition(J.map(l, "definition"), grid, brand), "layout " + l.get("name"));
        }
    }

    @Test void everyCombinationGeneratesAReadableGraphicThatFits() {
        int rendered = 0;
        List<String> problems = new ArrayList<>();
        for (Object o : J.list(seed, "layouts")) {
            Map<String, Object> l = J.map(o);
            int photos = J.integer(l, "photoCount", 0);
            for (String st : CONTENT.keySet())
                for (String aud : List.of("faculty", "college", "high_school"))
                    for (String goal : List.of("share_finding", "registrations", "celebrate", "recruit", "awareness")) {
                        Map<String, Object> doc = build(l, st, aud, goal, photos);
                        var fits = DesignRenderer.measure(doc);
                        for (var c : DesignValidator.checks(doc, fits))
                            if (!"ok".equals(c.get("level"))) problems.add(l.get("name") + " / " + st + " / " + aud + " / " + goal + ": " + c.get("label"));
                        rendered++;
                    }
        }
        assertEquals(24 * 7 * 3 * 5, rendered);
        assertEquals(List.of(), problems);
    }

    @Test void rendersAPngAtTheFormatSize() throws Exception {
        Map<String, Object> doc = build(layout("instagram_square", "B-fullbleed", 2), "event", "college", "registrations", 2);
        var result = DesignRenderer.render(doc, IMAGES);
        BufferedImage png = javax.imageio.ImageIO.read(new java.io.ByteArrayInputStream(result.png()));
        assertEquals(1080, png.getWidth());
        assertEquals(1080, png.getHeight());
        assertFalse(result.fits().get("headline").overflow());
    }

    // ---------------------------------------------------------------- generator rules are data, not code
    @Test void audienceChangesStyleNotLayout() {
        Map<String, Object> l = layout("instagram_square", "A-editorial", 1);
        Map<String, Object> faculty = build(l, "event", "faculty", "awareness", 1), hs = build(l, "event", "high_school", "awareness", 1);
        assertEquals(J.list(faculty, "elements").size(), J.list(hs, "elements").size());
        Map<String, Object> fs = J.map(J.map(J.map(faculty, "tokens"), "styles"), "headline"), hss = J.map(J.map(J.map(hs, "tokens"), "styles"), "headline");
        assertTrue(J.num(hss, "maxPx", 0) > J.num(fs, "maxPx", 0), "high school headlines are bigger");
        assertEquals("upper", hss.get("case"));
        assertNull(fs.get("case"), "family A keeps sentence case for faculty");
        assertEquals(2, J.list(TemplateResolver.byId(hs).get("meta"), "items").size(), "high school shows fewer details");
    }

    @Test void goalSetsTheCallToActionAndEmphasis() {
        Map<String, Object> l = layout("instagram_square", "C-typeled", 1);
        assertEquals("Register · link in bio", TemplateResolver.byId(build(l, "event", "college", "registrations", 1)).get("cta").get("text"));
        var items = J.list(TemplateResolver.byId(build(l, "research_paper", "college", "share_finding", 1)).get("meta"), "items");
        assertEquals("keyFinding", J.map(items.get(0)).get("key"), "the goal's emphasis comes first");
    }

    @Test void contentTypeSetsTheEyebrow() {
        Map<String, Object> doc = build(layout("instagram_square", "A-editorial", 1), "senior_design", "faculty", "awareness", 1);
        assertEquals("Industry Project", TemplateResolver.byId(doc).get("eyebrow").get("text"));
    }

    @Test void missingPhotoBlocks() {
        Map<String, Object> doc = build(layout("instagram_square", "A-editorial", 2), "event", "college", "awareness", 1);
        assertTrue(DesignValidator.blocked(DesignValidator.checks(doc, DesignRenderer.measure(doc))));
    }

    // ---------------------------------------------------------------- what faculty may and may not change
    @Test void textEditsAreKeptAndMarkedEdited() {
        Map<String, Object> base = build(layout("instagram_square", "A-editorial", 1), "event", "college", "awareness", 1);
        Map<String, Object> edited = J.copy(base);
        TemplateResolver.byId(edited).get("headline").put("text", "Hack the Lake is back");
        Map<String, Object> saved = TemplateResolver.applyEdits(base, edited, id -> true);
        assertEquals("Hack the Lake is back", TemplateResolver.byId(saved).get("headline").get("text"));
        assertEquals(true, TemplateResolver.byId(saved).get("headline").get("edited"));
    }

    @Test void theLogoCannotMove() {
        Map<String, Object> base = build(layout("instagram_square", "A-editorial", 1), "event", "college", "awareness", 1);
        Map<String, Object> edited = J.copy(base);
        TemplateResolver.byId(edited).get("logo").put("box", J.of("c", 0, "r", 0, "w", 1, "h", 1));
        assertThrows(TemplateResolver.EditRejected.class, () -> TemplateResolver.applyEdits(base, edited, id -> true));
    }

    @Test void boxesSnapToTheGridAndStayInsideTheSafeArea() {
        Map<String, Object> base = build(layout("instagram_square", "A-editorial", 1), "event", "college", "awareness", 1);
        Map<String, Object> half = J.copy(base);
        TemplateResolver.byId(half).get("headline").put("box", J.of("c", 0.5, "r", 7, "w", 11, "h", 3));
        assertThrows(TemplateResolver.EditRejected.class, () -> TemplateResolver.applyEdits(base, half, id -> true));
        Map<String, Object> outside = J.copy(base);
        TemplateResolver.byId(outside).get("headline").put("box", J.of("c", 4, "r", 7, "w", 11, "h", 3));
        assertThrows(TemplateResolver.EditRejected.class, () -> TemplateResolver.applyEdits(base, outside, id -> true));
        Map<String, Object> moved = J.copy(base);
        TemplateResolver.byId(moved).get("headline").put("box", J.of("c", 1, "r", 7, "w", 10, "h", 3));
        assertEquals(1, J.integer(J.map(TemplateResolver.byId(TemplateResolver.applyEdits(base, moved, id -> true)).get("headline"), "box"), "c", -1));
    }

    @Test void colorsAndStylesAlwaysComeFromTheServer() {
        Map<String, Object> base = build(layout("instagram_square", "A-editorial", 1), "event", "college", "awareness", 1);
        Map<String, Object> edited = J.copy(base);
        J.map(J.map(edited, "tokens"), "colors").put("primary", "#00FF00");
        TemplateResolver.byId(edited).get("headline").put("color", "accent");
        Map<String, Object> saved = TemplateResolver.applyEdits(base, edited, id -> true);
        assertEquals("#97002E", J.map(J.map(saved, "tokens"), "colors").get("primary"));
        assertEquals("primary", TemplateResolver.byId(saved).get("headline").get("color"));
    }

    @Test void onlyThisRequestsPhotosOrTheLibrary() {
        Map<String, Object> base = build(layout("instagram_square", "A-editorial", 1), "event", "college", "awareness", 1);
        Map<String, Object> edited = J.copy(base);
        J.map(TemplateResolver.byId(edited).get("photo"), "image").put("assetId", 999L);
        assertThrows(TemplateResolver.EditRejected.class, () -> TemplateResolver.applyEdits(base, edited, id -> id != 999L));
    }

    @Test void unknownElementsAreRejected() {
        Map<String, Object> base = build(layout("instagram_square", "A-editorial", 1), "event", "college", "awareness", 1);
        Map<String, Object> edited = J.copy(base);
        J.list(edited, "elements").add(J.of("id", "sticker", "type", "text", "text", "hi"));
        assertThrows(TemplateResolver.EditRejected.class, () -> TemplateResolver.applyEdits(base, edited, id -> true));
    }

    @Test void addPhotoKeepsEditedTextAndPhotos() {
        Map<String, Object> one = build(layout("instagram_square", "C-typeled", 1), "event", "college", "awareness", 1);
        TemplateResolver.byId(one).get("headline").put("text", "My own headline");
        TemplateResolver.byId(one).get("headline").put("edited", true);
        Map<String, Object> two = TemplateResolver.carryOver(build(layout("instagram_square", "C-typeled", 2), "event", "college", "awareness", 0), one);
        assertEquals("My own headline", TemplateResolver.byId(two).get("headline").get("text"));
        assertEquals(1L, J.map(TemplateResolver.byId(two).get("photo"), "image").get("assetId"));
        assertNull(J.map(TemplateResolver.byId(two).get("photo2"), "image").get("assetId"), "the new spot waits for a photo");
    }

    @Test void refreshUpdatesOnlyUneditedText() {
        Map<String, Object> l = layout("instagram_square", "A-editorial", 1);
        Map<String, Object> saved = build(l, "event", "college", "awareness", 1);
        TemplateResolver.byId(saved).get("eyebrow").put("text", "Hackathon");
        TemplateResolver.byId(saved).get("eyebrow").put("edited", true);
        CONTENT.get("event").put("draft:headline", "Hack the Lake: registration open");
        try {
            Map<String, Object> fresh = build(l, "event", "college", "awareness", 1);
            assertTrue(TemplateResolver.refresh(saved, fresh));
            assertEquals("Hack the Lake: registration open", TemplateResolver.byId(saved).get("headline").get("text"));
            assertEquals("Hackathon", TemplateResolver.byId(saved).get("eyebrow").get("text"));
        } finally {
            CONTENT.get("event").put("draft:headline", "Hack the Lake returns");
        }
    }

    // ---------------------------------------------------------------- contrast maths
    @Test void wcagContrast() {
        assertEquals(21.0, Contrast.ratio("#FFFFFF", "#000000"), 0.01);
        assertTrue(Contrast.ratio("#FFFFFF", "#97002E") >= 4.5);
        assertTrue(Contrast.ratio("#FBAF3F", "#F7F5F2") < 3, "gold is never used as text on the paper color");
    }

    @Test void lowContrastTextIsBlocked() {
        Map<String, Object> doc = build(layout("instagram_square", "A-editorial", 1), "event", "college", "awareness", 1);
        TemplateResolver.byId(doc).get("headline").put("color", "accent");   // gold on off-white
        assertTrue(DesignValidator.checks(doc, DesignRenderer.measure(doc)).stream()
            .anyMatch(c -> "block".equals(c.get("level")) && String.valueOf(c.get("label")).contains("hard to read")));
    }

    @Test void tooLongTextIsBlocked() {
        Map<String, Object> doc = build(layout("instagram_square", "B-fullbleed", 1), "event", "college", "awareness", 1);
        TemplateResolver.byId(doc).get("headline").put("text", "A headline this long can never fit: ".repeat(7));   // about 250 characters
        assertTrue(DesignValidator.blocked(DesignValidator.checks(doc, DesignRenderer.measure(doc))));
    }
}
