package edu.gannon.cis.studio.graphics;

import edu.gannon.cis.studio.common.ApiException;
import java.awt.Color;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;

/**
 * Everything the renderer needs to draw one template. It comes from a row of GRAPHIC_TEMPLATE, so templates are data:
 * the Admin adds or edits a row and the next graphic uses it, with no code change.
 */
public record TemplateSpec(String name, int width, int height, String layout, String bgColor, String accentColor,
                           String textColor, String footerText, String photoShape) {
    public static final Set<String> LAYOUTS = Set.of("photo-right", "photo-left", "photo-top", "text-only");
    public static final Set<String> SHAPES = Set.of("circle", "square");
    public static final String BG = "#97002E", ACCENT = "#FBAF3F", TEXT = "#FFFFFF";
    public static final String FOOTER = "Gannon University · Computer and Information Science";
    public static final int MIN_SIZE = 100, MAX_SIZE = 4000, MAX_FOOTER = 80;
    private static final Pattern HEX = Pattern.compile("^#[0-9A-Fa-f]{6}$");

    /** Wide images (website, LinkedIn, newsletter) put the photo beside the headline; square and tall ones stack them. */
    public static String defaultLayout(int width, int height) { return width >= height * 1.3 ? "photo-right" : "photo-top"; }

    public static TemplateSpec defaults(String name, int width, int height) {
        return new TemplateSpec(name, width, height, defaultLayout(width, height), BG, ACCENT, TEXT, FOOTER, "circle");
    }

    /** Reads a GRAPHIC_TEMPLATE row (column names as in the table). A missing or invalid value falls back to the default. */
    public static TemplateSpec fromRow(Map<String, Object> r) {
        int w = ((Number) r.get("width")).intValue(), h = ((Number) r.get("height")).intValue();
        String layout = text(r.get("layout"));
        String shape = text(r.get("photo_shape"));
        String footer = text(r.get("footer_text"));
        return new TemplateSpec(text(r.get("name")), w, h,
            LAYOUTS.contains(layout) ? layout : defaultLayout(w, h),
            hex(r.get("bg_color"), BG), hex(r.get("accent_color"), ACCENT), hex(r.get("text_color"), TEXT),
            footer == null ? FOOTER : footer, SHAPES.contains(shape) ? shape : "circle");
    }

    public Color bg() { return Color.decode(bgColor); }
    public Color accent() { return Color.decode(accentColor); }
    public Color text() { return Color.decode(textColor); }

    // ---------------------------------------------------------------- validation of what an Admin types
    public static int size(Integer v, int fallback, String what) {
        int n = v == null ? fallback : v;
        if (n < MIN_SIZE || n > MAX_SIZE) throw ApiException.badRequest(what + " must be between " + MIN_SIZE + " and " + MAX_SIZE + " pixels.");
        return n;
    }
    public static String layout(String v, int w, int h) {
        if (v == null || v.isBlank()) return defaultLayout(w, h);
        if (!LAYOUTS.contains(v)) throw ApiException.badRequest("Layout must be one of " + new java.util.TreeSet<>(LAYOUTS) + ".");
        return v;
    }
    public static String shape(String v) {
        if (v == null || v.isBlank()) return "circle";
        if (!SHAPES.contains(v)) throw ApiException.badRequest("Photo shape must be circle or square.");
        return v;
    }
    public static String color(String v, String fallback, String what) {
        if (v == null || v.isBlank()) return fallback;
        if (!HEX.matcher(v.trim()).matches()) throw ApiException.badRequest(what + " must be a color like #97002E.");
        return v.trim().toUpperCase(java.util.Locale.ROOT);
    }
    public static String footer(String v) {
        if (v == null) return FOOTER;
        String t = v.trim();
        if (t.length() > MAX_FOOTER) throw ApiException.badRequest("Footer text can be at most " + MAX_FOOTER + " characters.");
        return t;
    }

    private static String text(Object o) { return o == null ? null : o.toString(); }
    private static String hex(Object o, String fallback) { String s = text(o); return s != null && HEX.matcher(s).matches() ? s : fallback; }
}
