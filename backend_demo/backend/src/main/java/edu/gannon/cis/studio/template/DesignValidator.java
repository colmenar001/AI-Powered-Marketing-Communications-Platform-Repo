package edu.gannon.cis.studio.template;

import java.awt.geom.Rectangle2D;
import java.util.ArrayList;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * The template rules (TEMPLATE_SYSTEM.md §9.8), as static checks in the style of graphics/TemplateSpec.
 * checks() grades a design the way check_result grades an article: "block" stops Submit and Approve, "warn" is advice,
 * "ok" is shown as passed. validateDefinition() is what an Admin's layout edit must pass before it is saved.
 */
public final class DesignValidator {
    private DesignValidator() {}

    public static Map<String, Object> check(String level, String label) { return J.of("level", level, "label", label); }

    // ---------------------------------------------------------------- a saved design
    public static List<Map<String, Object>> checks(Map<String, Object> doc, Map<String, DesignRenderer.Fit> fits) {
        List<Map<String, Object>> out = new ArrayList<>();
        Map<String, Object> fmt = J.map(doc, "format"), tokens = J.map(doc, "tokens"), colors = J.map(tokens, "colors");
        List<Object> els = J.list(doc, "elements");
        boolean contrastOk = true, fitOk = true;
        for (int i = 0; i < els.size(); i++) {
            Map<String, Object> e = J.map(els.get(i));
            String type = J.str(e, "type", "");
            String label = TemplateResolver.label(e);
            if ("image".equals(type) && J.map(e, "image").get("assetId") == null && !J.bool(e, "hidden"))
                out.add(check("block", label + " is empty. Add a photo, or choose a layout with fewer photos."));
            if (!"text".equals(type) || J.bool(e, "hidden")) continue;

            DesignRenderer.Fit fit = fits.get(J.str(e, "id"));
            if (fit != null && fit.overflow()) {
                fitOk = false;
                out.add(check("block", label + " does not fit its box, even at the smallest allowed size. Shorten it or make the box bigger."));
            }
            int max = J.integer(e, "maxChars", 0);
            String text = J.str(e, "text", "");
            if (max > 0 && text.length() > max) out.add(check("warn", label + " has " + text.length() + " characters; under " + max + " reads better for this audience."));
            for (Object o : J.list(e, "items")) {
                Map<String, Object> it = J.map(o);
                int im = J.integer(it, "maxChars", 0);
                if (im > 0 && J.str(it, "value", "").length() > im) out.add(check("warn", J.str(it, "label", "A detail") + " is long for this audience; under " + im + " characters reads better."));
            }

            // Contrast: what is underneath this text? Over a photo, assume the worst (pure white and pure black).
            Rectangle2D.Double tb = DesignRenderer.box(fmt, e);
            double[] fg;
            try { fg = Contrast.rgb(J.str(colors, J.str(e, "color", ""))); }
            catch (IllegalArgumentException ex) { out.add(check("block", label + " uses a color that is not in the brand kit.")); contrastOk = false; continue; }
            List<double[]> under = new ArrayList<>();
            under.add(Contrast.rgb(J.str(colors, J.str(J.map(doc, "background"), "color", "paper"), "#FFFFFF")));
            boolean overPhoto = false, scrimAfterPhoto = false;
            for (int k = 0; k < i; k++) {
                Map<String, Object> u = J.map(els.get(k));
                if (J.bool(u, "hidden")) continue;
                Rectangle2D.Double ub = DesignRenderer.box(fmt, u);
                if (!ub.intersects(tb)) continue;
                String ut = J.str(u, "type", "");
                if ("image".equals(ut)) {
                    under = new ArrayList<>(List.of(new double[] {1, 1, 1}, new double[] {0, 0, 0}));
                    overPhoto = true; scrimAfterPhoto = false;
                } else if ("shape".equals(ut) && !"line".equals(J.str(u, "shape"))) {
                    Map<String, Object> fill = J.map(u, "fill");
                    double[] c;
                    try { c = Contrast.rgb(J.str(colors, J.str(fill, "color", ""))); } catch (IllegalArgumentException ex) { continue; }
                    double op = J.num(fill, "opacity", 1);
                    if ("to-top".equals(J.str(fill, "gradient"))) {
                        double t = Math.max(0, Math.min(1, (tb.y - ub.y) / ub.height));   // weakest point = top of the text
                        op *= t;
                    }
                    List<double[]> next = new ArrayList<>();
                    for (double[] bg : under) next.add(Contrast.blend(c, bg, op));
                    under = next;
                    if (overPhoto) scrimAfterPhoto = true;
                }
            }
            double px = fit == null ? 0 : fit.px();
            double need = Contrast.required(px);
            double worst = Double.MAX_VALUE;
            for (double[] bg : under) worst = Math.min(worst, Contrast.ratio(fg, bg));
            if (overPhoto && !scrimAfterPhoto) {
                contrastOk = false;
                out.add(check("block", label + " sits on a photo without an overlay. Move it onto the colored area."));
            } else if (worst + 1e-9 < need) {
                contrastOk = false;
                out.add(check("block", String.format("%s is hard to read on its background (%.1f:1, needs %.1f:1).", label, worst, need)));
            }
            // Text the labelled details draw in a second color (labels) must pass too.
            String lc = J.str(e, "labelColor");
            if (lc != null && !J.list(e, "items").isEmpty()) {
                double lw = Double.MAX_VALUE;
                try { double[] l = Contrast.rgb(J.str(colors, lc, "")); for (double[] bg : under) lw = Math.min(lw, Contrast.ratio(l, bg)); }
                catch (IllegalArgumentException ex) { lw = 0; }
                if (lw + 1e-9 < 4.5) { contrastOk = false; out.add(check("block", String.format("The detail labels are hard to read (%.1f:1, needs 4.5:1).", lw))); }
            }
        }
        if (contrastOk) out.add(check("ok", "All text passes WCAG AA contrast"));
        if (fitOk) out.add(check("ok", "All text fits inside the safe margins"));
        out.add(check("ok", "Logo, colors and fonts come from the brand kit"));
        return out;
    }

    public static boolean blocked(List<Map<String, Object>> checks) {
        for (Map<String, Object> c : checks) if ("block".equals(J.str(c, "level"))) return true;
        return false;
    }

    // ---------------------------------------------------------------- a layout an Admin saves
    private static final Set<String> TYPES = Set.of("text", "image", "shape", "logo");
    private static final Set<String> SIDES = Set.of("top", "right", "bottom", "left");

    /**
     * Problems with a layout definition, in plain sentences (empty = fine). Checks the grid, element types, token names,
     * photo count and the locked logo, so an Admin can't save a layout that would break every post made from it.
     */
    public static List<String> validateDefinition(Map<String, Object> def, Map<String, Object> grid, Map<String, Object> brandTokens) {
        List<String> errors = new ArrayList<>();
        int cols = J.integer(grid, "cols", 12), rows = J.integer(grid, "rows", 12);
        Map<String, Object> colors = J.map(brandTokens, "colors"), styles = J.map(brandTokens, "styles");
        if (!colors.containsKey(J.str(J.map(def, "background"), "color", ""))) errors.add("Pick a background color from the brand kit.");
        List<Object> els = J.list(def, "elements");
        if (els.isEmpty()) errors.add("A layout needs at least one element.");
        Set<String> ids = new HashSet<>();
        int images = 0, logos = 0;
        boolean headline = false;
        for (Object o : els) {
            Map<String, Object> e = J.map(o);
            String id = J.str(e, "id", ""), type = J.str(e, "type", "");
            if (id.isBlank() || !ids.add(id)) errors.add("Every element needs its own id (" + (id.isBlank() ? "blank" : id) + ").");
            if (!TYPES.contains(type)) { errors.add(id + ": the type must be text, image, shape or logo."); continue; }
            Map<String, Object> b = J.map(e, "box");
            boolean whole = true;
            for (String k : List.of("c", "r", "w", "h")) whole &= J.whole(b.get(k));
            int c = J.integer(b, "c", -1), r = J.integer(b, "r", -1), w = J.integer(b, "w", 0), h = J.integer(b, "h", 0);
            if (!whole || c < 0 || r < 0 || w < 1 || h < 1 || c + w > cols || r + h > rows)
                errors.add(id + ": the box must be whole grid units inside the " + cols + " x " + rows + " grid.");
            for (Object s : J.list(e, "bleed")) if (!SIDES.contains(J.str(s))) errors.add(id + ": bleed sides are top, right, bottom or left.");
            if (!J.list(e, "bleed").isEmpty() && "text".equals(type)) errors.add(id + ": text can't bleed off the canvas.");
            switch (type) {
                case "text" -> {
                    if (!styles.containsKey(J.str(e, "style", ""))) errors.add(id + ": style " + J.str(e, "style") + " is not in the brand kit.");
                    if (!colors.containsKey(J.str(e, "color", ""))) errors.add(id + ": color " + J.str(e, "color") + " is not in the brand kit.");
                    if (J.str(e, "slot") == null) errors.add(id + ": a text element needs a slot.");
                    if ("headline".equals(J.str(e, "slot"))) headline = true;
                }
                case "image" -> {
                    images++;
                    String expected = images == 1 ? "photo" : "photo" + images;
                    if (!expected.equals(J.str(e, "slot"))) errors.add(id + ": photo spots are named photo, photo2, photo3 in order.");
                }
                case "shape" -> {
                    if (!colors.containsKey(J.str(J.map(e, "fill"), "color", ""))) errors.add(id + ": the fill color is not in the brand kit.");
                    if (!Set.of("rect", "line").contains(J.str(e, "shape", "rect"))) errors.add(id + ": shapes are rect or line.");
                }
                case "logo" -> logos++;
                default -> { }
            }
        }
        if (images > 3) errors.add("A layout can hold at most 3 photos.");
        if (images != J.integer(def, "photoCount", -1)) errors.add("photoCount must match the number of photo spots (" + images + ").");
        if (logos != 1) errors.add("A layout needs exactly one logo.");
        if (!headline) errors.add("A layout needs a headline.");
        return errors;
    }
}
