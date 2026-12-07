package edu.gannon.cis.studio.template;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * The generator: layout (from assignments) + slots (from the source type) + style (from the audience) + goal + brand kit
 * -> a self-contained design document (TEMPLATE_SYSTEM.md §9.4). One generic function for every combination: there is no
 * "if event" anywhere. The dashboard's lib-template.js mirrors this for mock mode and live previews.
 *
 * The document is a snapshot: colors and styles are copied in, so later brand-kit or layout edits never restyle a saved
 * or approved post.
 */
public final class TemplateResolver {
    private TemplateResolver() {}

    /** Everything the generator needs, already loaded from the database (or the seed JSON in tests and mock mode). */
    public record Inputs(Map<String, Object> format, Map<String, Object> layout, Map<String, Object> sourceType,
                         Map<String, Object> audience, Map<String, Object> goal, Map<String, Object> brandTokens,
                         Map<String, String> content, String contentType, List<Long> photoAssetIds) {}

    public static final Set<String> SPECIAL_SLOTS = Set.of("headline", "eyebrow", "*details", "brand:departmentName", "cta");
    public static final int MAX_TEXT = 300;

    // ---------------------------------------------------------------- build
    public static Map<String, Object> build(Inputs in) {
        Map<String, Object> def = J.map(in.layout(), "definition");
        Map<String, Object> grid = J.map(in.format(), "grid");
        Map<String, Object> audTokens = J.map(in.audience(), "tokens");

        Map<String, Object> tokens = tokens(in.brandTokens(), J.map(def, "styleOverrides"), audTokens);
        List<Map<String, Object>> slots = slots(in.sourceType());
        double factor = J.num(audTokens, "maxCharsFactor", 1.0);

        Map<String, Object> doc = new LinkedHashMap<>();
        doc.put("schemaVersion", 1);
        doc.put("layoutId", in.layout().get("id"));
        doc.put("layoutVersion", J.integer(in.layout(), "version", 1));
        doc.put("family", J.str(def, "family", J.str(in.layout(), "family")));
        doc.put("photoCount", J.integer(def, "photoCount", 0));
        doc.put("format", J.of("code", in.format().get("code"), "width", J.integer(in.format(), "width", 1080),
            "height", J.integer(in.format(), "height", 1080), "cols", J.integer(grid, "cols", 12), "rows", J.integer(grid, "rows", 12),
            "safe", J.copy(J.map(grid, "safe"))));
        doc.put("sourceType", in.sourceType().get("code"));
        doc.put("audience", in.audience().get("code"));
        doc.put("goal", in.goal() == null ? null : in.goal().get("code"));
        doc.put("contentType", in.contentType());
        doc.put("tokens", tokens);
        doc.put("background", J.copy(J.map(def, "background")));

        List<Object> elements = new ArrayList<>();
        int photoIndex = 0;
        int accentWeight = J.integer(audTokens, "accentWeight", 0);
        for (Object o : J.list(def, "elements")) {
            Map<String, Object> e = J.copy(J.map(o));
            String type = J.str(e, "type");
            switch (type == null ? "" : type) {
                case "text" -> resolveText(e, in, slots, factor, tokens);
                case "image" -> {
                    Long asset = photoIndex < in.photoAssetIds().size() ? in.photoAssetIds().get(photoIndex) : null;
                    photoIndex++;
                    Map<String, Object> focal = J.map(e, "focal");
                    e.put("image", J.of("assetId", asset, "crop", J.of("x", J.num(focal, "x", 0.5), "y", J.num(focal, "y", 0.5), "zoom", 1.0)));
                }
                case "shape" -> {
                    // The audience's accent weight thickens or thins the gold rules (energy without a new layout).
                    Map<String, Object> fill = J.map(e, "fill");
                    if ("line".equals(J.str(e, "shape")) && "accent".equals(J.str(fill, "color")) && accentWeight > 0) {
                        fill.put("weight", accentWeight);
                        e.put("fill", fill);
                    }
                }
                case "logo" -> e.put("locks", J.of("move", true, "resize", true, "delete", true));   // always locked
                default -> { }
            }
            elements.add(e);
        }
        doc.put("elements", elements);
        return doc;
    }

    /** Brand tokens, then the layout's own style tweaks (null removes a key), then the audience's type scale and case. */
    static Map<String, Object> tokens(Map<String, Object> brand, Map<String, Object> styleOverrides, Map<String, Object> aud) {
        Map<String, Object> t = J.copy(brand);
        Map<String, Object> styles = J.map(t, "styles");
        styleOverrides.forEach((name, over) -> {
            Map<String, Object> st = J.map(styles, name);
            J.map(over).forEach((k, v) -> { if (v == null) st.remove(k); else st.put(k, v); });
            styles.put(name, st);
        });
        double scale = J.num(aud, "headlineScale", 1.0);
        String caseRule = J.str(aud, "headlineCase");
        styles.forEach((name, o) -> {
            if (!name.startsWith("headline")) return;
            Map<String, Object> st = J.map(o);
            int min = J.integer(st, "minPx", 40);
            st.put("maxPx", Math.max(min, (int) Math.round(J.num(st, "maxPx", 100) * scale)));
            if ("upper".equals(caseRule)) st.put("case", "upper");
            else if ("sentence".equals(caseRule)) st.remove("case");
        });
        t.put("styles", styles);
        return t;
    }

    static List<Map<String, Object>> slots(Map<String, Object> sourceType) {
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object o : J.list(sourceType, "slots")) out.add(J.map(o));
        return out;
    }

    private static Map<String, Object> slot(List<Map<String, Object>> slots, String key) {
        for (Map<String, Object> s : slots) if (key.equals(J.str(s, "key"))) return s;
        return null;
    }

    /** The value a slot's source points at, or "" when it is empty (input slots start empty). */
    static String valueOf(Map<String, Object> slot, Inputs in) {
        String src = J.str(slot, "source", "input");
        if (src.startsWith("static:")) {
            if ("eyebrow".equals(J.str(slot, "key"))) {
                for (Object o : J.list(in.sourceType(), "contentTypes")) {
                    Map<String, Object> ct = J.map(o);
                    if (in.contentType() != null && in.contentType().equals(J.str(ct, "type")) && J.str(ct, "eyebrow") != null) return J.str(ct, "eyebrow");
                }
            }
            return src.substring(7);
        }
        if (src.equals("input")) return "";
        String v = in.content() == null ? null : in.content().get(src);
        return v == null ? "" : v.trim();
    }

    private static void resolveText(Map<String, Object> e, Inputs in, List<Map<String, Object>> slots, double factor, Map<String, Object> tokens) {
        String slotName = J.str(e, "slot", "");
        e.put("edited", false);
        switch (slotName) {
            case "*details" -> {
                e.put("items", details(e, in, slots, factor));
                e.put("allowedKeys", detailKeys(slots));
                e.put("hidden", J.list(e, "items").isEmpty());
            }
            case "brand:departmentName" -> {
                setText(e, J.str(tokens, "departmentName", ""), "brand:departmentName", 60);
                e.put("locks", merged(J.map(e, "locks"), "editText"));
            }
            case "cta" -> {
                String cta = in.goal() == null ? "" : J.str(in.goal(), "cta", "");
                setText(e, cta, "goal:cta", 40);
            }
            default -> {
                Map<String, Object> s = slot(slots, slotName);
                if (s == null) { setText(e, "", "input", MAX_TEXT); break; }
                int max = (int) Math.max(10, Math.round(J.num(s, "maxChars", 80) * ("headline".equals(slotName) ? 1.0 : factor)));
                setText(e, valueOf(s, in), J.str(s, "source", "input"), max);
            }
        }
    }

    private static void setText(Map<String, Object> e, String text, String source, int maxChars) {
        e.put("text", text == null ? "" : text);
        e.put("textSource", source);
        e.put("maxChars", maxChars);
        e.put("hidden", text == null || text.isBlank());
    }

    private static Map<String, Object> merged(Map<String, Object> locks, String add) {
        Map<String, Object> m = new LinkedHashMap<>(locks);
        m.put(add, true);
        return m;
    }

    static List<Object> detailKeys(List<Map<String, Object>> slots) {
        List<Object> keys = new ArrayList<>();
        for (Map<String, Object> s : slots) {
            String k = J.str(s, "key");
            if (!"headline".equals(k) && !"eyebrow".equals(k)) keys.add(k);
        }
        return keys;
    }

    /**
     * The detail rows: every non-headline slot with a value, short enough for this element, the goal's emphasis first,
     * then as many as the audience shows (by slot priority), displayed in slot order.
     */
    static List<Object> details(Map<String, Object> e, Inputs in, List<Map<String, Object>> slots, double factor) {
        String emphasis = in.goal() == null ? null : J.str(in.goal(), "emphasis");
        int maxItems = J.integer(e, "maxItems", 3);
        int maxItemChars = J.integer(e, "maxItemChars", 200);
        int show = Math.min(maxItems, J.integer(J.map(in.audience(), "tokens"), "detailSlots", 3));
        List<Map<String, Object>> candidates = new ArrayList<>();
        for (Map<String, Object> s : slots) {
            String k = J.str(s, "key");
            if ("headline".equals(k) || "eyebrow".equals(k)) continue;
            String v = valueOf(s, in);
            if (v.isEmpty() || v.length() > maxItemChars) continue;
            candidates.add(s);
        }
        List<Map<String, Object>> chosen = new ArrayList<>(candidates);
        chosen.sort(Comparator.comparingDouble(s -> J.str(s, "key").equals(emphasis) ? -1 : J.num(s, "priority", 9)));
        if (chosen.size() > show) chosen = chosen.subList(0, Math.max(0, show));
        Set<String> keep = new HashSet<>();
        for (Map<String, Object> s : chosen) keep.add(J.str(s, "key"));
        List<Object> items = new ArrayList<>();
        // Emphasis first, then the source type's own order.
        for (Map<String, Object> s : candidates) if (J.str(s, "key").equals(emphasis) && keep.contains(emphasis)) items.add(item(s, in, factor));
        for (Map<String, Object> s : candidates) if (keep.contains(J.str(s, "key")) && !J.str(s, "key").equals(emphasis)) items.add(item(s, in, factor));
        return items;
    }

    private static Map<String, Object> item(Map<String, Object> s, Inputs in, double factor) {
        return J.of("key", J.str(s, "key"), "label", J.str(s, "label"), "value", valueOf(s, in), "source", J.str(s, "source"),
            "maxChars", (int) Math.max(10, Math.round(J.num(s, "maxChars", 80) * factor)), "edited", false);
    }

    // ---------------------------------------------------------------- keeping a saved design up to date
    /**
     * Refreshes text the faculty member has not edited from its sources (for example, the draft headline changed after
     * they edited the article). Edited text is never overwritten. Returns true when anything changed.
     */
    public static boolean refresh(Map<String, Object> doc, Map<String, Object> fresh) {
        boolean changed = false;
        Map<String, Map<String, Object>> byId = byId(fresh);
        for (Object o : J.list(doc, "elements")) {
            Map<String, Object> e = J.map(o);
            if (!"text".equals(J.str(e, "type")) || J.bool(e, "edited")) continue;
            Map<String, Object> f = byId.get(J.str(e, "id"));
            if (f == null) continue;
            for (String k : List.of("text", "items")) {
                if (f.containsKey(k) && !f.get(k).equals(e.get(k))) { e.put(k, J.copy(f.get(k))); changed = true; }
            }
            if (f.containsKey("hidden") && !J.bool(e, "userHidden") && J.bool(f, "hidden") != J.bool(e, "hidden")) { e.put("hidden", f.get("hidden")); changed = true; }
        }
        return changed;
    }

    /**
     * Moving to another layout (Add photo / Remove photo, or a different family): keeps the faculty member's edited text
     * (matched by slot), their photos in order, and their crop. Boxes come from the new layout.
     */
    public static Map<String, Object> carryOver(Map<String, Object> fresh, Map<String, Object> old) {
        Map<String, Map<String, Object>> oldBySlot = new LinkedHashMap<>();
        List<Map<String, Object>> oldImages = new ArrayList<>();
        for (Object o : J.list(old, "elements")) {
            Map<String, Object> e = J.map(o);
            if ("text".equals(J.str(e, "type")) && J.str(e, "slot") != null) oldBySlot.putIfAbsent(J.str(e, "slot"), e);
            if ("image".equals(J.str(e, "type"))) oldImages.add(e);
        }
        int img = 0;
        for (Object o : J.list(fresh, "elements")) {
            Map<String, Object> e = J.map(o);
            if ("text".equals(J.str(e, "type"))) {
                Map<String, Object> was = oldBySlot.get(J.str(e, "slot"));
                if (was != null && J.bool(was, "edited")) {
                    if (was.containsKey("text")) e.put("text", was.get("text"));
                    if (was.containsKey("items")) e.put("items", J.copy(was.get("items")));
                    e.put("edited", true);
                    e.put("hidden", J.bool(was, "hidden"));
                }
                if (was != null && J.bool(was, "userHidden")) { e.put("hidden", true); e.put("userHidden", true); }
            } else if ("image".equals(J.str(e, "type"))) {
                // Fill the new photo spots in order with photos the design already had.
                while (img < oldImages.size() && J.map(J.map(oldImages.get(img), "image")).get("assetId") == null) img++;
                if (img < oldImages.size()) {
                    Map<String, Object> wasImage = J.map(oldImages.get(img), "image");
                    e.put("image", J.copy(wasImage));
                    img++;
                }
            }
        }
        return fresh;
    }

    /** Which photos a design uses, in order (a design that drops a photo can bring it back with Add photo). */
    public static List<Long> photoAssets(Map<String, Object> doc) {
        List<Long> ids = new ArrayList<>();
        for (Object o : J.list(doc, "elements")) {
            Map<String, Object> e = J.map(o);
            if (!"image".equals(J.str(e, "type"))) continue;
            Object id = J.map(e, "image").get("assetId");
            if (id instanceof Number n) ids.add(n.longValue());
        }
        return ids;
    }

    // ---------------------------------------------------------------- applying the faculty member's edits safely
    /** Thrown when an edit breaks a layout rule (locked element, outside the grid, unknown element). Shown as a 400. */
    public static class EditRejected extends RuntimeException {
        public EditRejected(String message) { super(message); }
    }

    /** Checks a photo the client wants to use belongs to this request or the approved library. */
    public interface AssetCheck { boolean allowed(long assetId); }

    /**
     * Applies only what a faculty member may change (position and size of unlocked elements on the grid, text, hidden
     * flags, photos and crops) onto a design freshly generated by the server. Colors, styles, the logo, the format and
     * anything locked always come from the server, so a hand-crafted request cannot break the brand rules.
     */
    public static Map<String, Object> applyEdits(Map<String, Object> base, Map<String, Object> edited, AssetCheck assets) {
        Map<String, Object> doc = J.copy(base);
        Map<String, Map<String, Object>> edits = byId(edited);
        Set<String> known = new HashSet<>();
        int cols = J.integer(J.map(doc, "format"), "cols", 12), rows = J.integer(J.map(doc, "format"), "rows", 12);
        for (Object o : J.list(doc, "elements")) {
            Map<String, Object> e = J.map(o);
            String id = J.str(e, "id");
            known.add(id);
            Map<String, Object> ed = edits.get(id);
            String label = label(e);
            if (ed == null) {
                if (J.lockedOn(e, "delete") || "shape".equals(J.str(e, "type"))) throw new EditRejected(label + " is part of the layout and can't be removed.");
                e.put("hidden", true); e.put("userHidden", true);
                continue;
            }
            // Position and size: whole grid units inside the grid; bleeding and locked elements stay put.
            Map<String, Object> box = J.map(e, "box"), nb = J.map(ed, "box");
            if (!nb.isEmpty() && !sameBox(box, nb)) {
                for (String k : List.of("c", "r", "w", "h")) if (!J.whole(nb.get(k))) throw new EditRejected(label + " must snap to the grid.");
                int c = J.integer(nb, "c", 0), r = J.integer(nb, "r", 0), w = J.integer(nb, "w", 1), h = J.integer(nb, "h", 1);
                boolean moved = c != J.integer(box, "c", 0) || r != J.integer(box, "r", 0);
                boolean resized = w != J.integer(box, "w", 1) || h != J.integer(box, "h", 1);
                if (!J.list(e, "bleed").isEmpty() || "shape".equals(J.str(e, "type")) || "logo".equals(J.str(e, "type")))
                    throw new EditRejected(label + " is fixed by the layout.");
                if (moved && J.lockedOn(e, "move")) throw new EditRejected(label + " can't be moved in this layout.");
                if (resized && J.lockedOn(e, "resize")) throw new EditRejected(label + " can't be resized in this layout.");
                if (w < 1 || h < 1 || c < 0 || r < 0 || c + w > cols || r + h > rows)
                    throw new EditRejected(label + " has to stay inside the safe margins.");
                e.put("box", J.of("c", c, "r", r, "w", w, "h", h));
            }
            // Optional elements the faculty member chose to hide (empty text is hidden automatically, not by them).
            if (J.bool(ed, "userHidden")) {
                if (J.lockedOn(e, "delete")) throw new EditRejected(label + " can't be hidden.");
                e.put("hidden", true); e.put("userHidden", true);
            }
            switch (J.str(e, "type", "")) {
                case "text" -> applyText(e, ed, label);
                case "image" -> applyImage(e, ed, label, assets);
                default -> { }
            }
        }
        for (String id : edits.keySet()) if (!known.contains(id)) throw new EditRejected("The design has an element (" + id + ") that this layout does not have.");
        return doc;
    }

    private static void applyText(Map<String, Object> e, Map<String, Object> ed, String label) {
        boolean locked = J.lockedOn(e, "editText");
        if (e.containsKey("items") && ed.containsKey("items")) {
            List<Object> allowed = J.list(e, "allowedKeys");
            List<Object> out = new ArrayList<>();
            Map<String, Map<String, Object>> baseItems = new LinkedHashMap<>();
            for (Object o : J.list(e, "items")) baseItems.put(J.str(J.map(o), "key"), J.map(o));
            Set<String> seen = new HashSet<>();
            for (Object o : J.list(ed, "items")) {
                Map<String, Object> it = J.map(o);
                String key = J.str(it, "key");
                if (key == null || !allowed.contains(key) || !seen.add(key)) throw new EditRejected("That detail does not belong to this kind of post.");
                String value = J.str(it, "value", "").trim();
                if (value.length() > 200) throw new EditRejected("Keep each detail under 200 characters.");
                Map<String, Object> b = baseItems.get(key);
                String label2 = J.str(it, "label");
                Map<String, Object> keep = b != null ? J.copy(b) : J.of("key", key, "label", label2 == null ? key : label2, "source", "input", "maxChars", 60);
                if (b == null || !value.equals(J.str(b, "value"))) keep.put("edited", true);
                keep.put("value", value);
                if (!value.isEmpty()) out.add(keep);
            }
            if (out.size() > J.integer(e, "maxItems", 3)) throw new EditRejected(label + " fits at most " + J.integer(e, "maxItems", 3) + " details.");
            if (locked && !out.equals(e.get("items"))) throw new EditRejected(label + " can't be edited.");
            if (!out.equals(e.get("items"))) { e.put("items", out); e.put("edited", true); }
            e.put("hidden", out.isEmpty() || J.bool(e, "userHidden"));
        } else if (ed.containsKey("text")) {
            String text = J.str(ed, "text", "").replace("\r", "");
            if (text.length() > MAX_TEXT) throw new EditRejected(label + " is too long (keep it under " + MAX_TEXT + " characters).");
            if (!text.equals(J.str(e, "text", ""))) {
                if (locked) throw new EditRejected(label + " can't be edited.");
                e.put("text", text);
                e.put("edited", true);
            }
            if (!J.bool(e, "userHidden")) e.put("hidden", text.isBlank());
        }
    }

    private static void applyImage(Map<String, Object> e, Map<String, Object> ed, String label, AssetCheck assets) {
        Map<String, Object> img = J.map(e, "image"), ni = J.map(ed, "image");
        if (ni.isEmpty()) return;
        Object id = ni.get("assetId");
        if (id != null) {
            if (!(id instanceof Number n) || !assets.allowed(n.longValue())) throw new EditRejected("Use a photo you uploaded for this post or one from the approved library.");
            if (!id.equals(img.get("assetId")) && J.lockedOn(e, "swapImage")) throw new EditRejected(label + " can't be swapped.");
            img.put("assetId", n.longValue());
        } else {
            img.put("assetId", null);
        }
        Map<String, Object> crop = J.map(ni, "crop");
        img.put("crop", J.of("x", clamp(J.num(crop, "x", 0.5), 0, 1), "y", clamp(J.num(crop, "y", 0.5), 0, 1), "zoom", clamp(J.num(crop, "zoom", 1), 1, 3)));
        e.put("image", img);
    }

    private static double clamp(double v, double lo, double hi) { return Math.max(lo, Math.min(hi, v)); }

    private static boolean sameBox(Map<String, Object> a, Map<String, Object> b) {
        for (String k : List.of("c", "r", "w", "h")) if (J.num(a, k, -1) != J.num(b, k, -2)) return false;
        return true;
    }

    static Map<String, Map<String, Object>> byId(Map<String, Object> doc) {
        Map<String, Map<String, Object>> m = new LinkedHashMap<>();
        for (Object o : J.list(doc, "elements")) { Map<String, Object> e = J.map(o); m.put(J.str(e, "id"), e); }
        return m;
    }

    /** "headline" -> "The headline", "photo2" -> "Photo 2": used in messages the faculty member reads. */
    static String label(Map<String, Object> e) {
        String id = J.str(e, "id", "element");
        if (id.startsWith("photo")) return "Photo " + (id.length() > 5 ? id.substring(5) : "1");
        return switch (id) {
            case "headline" -> "The headline";
            case "meta" -> "The details";
            case "eyebrow" -> "The eyebrow";
            case "dept" -> "The department name";
            case "cta" -> "The call to action";
            case "logo" -> "The logo";
            default -> "The " + id.toLowerCase(Locale.ROOT);
        };
    }
}
