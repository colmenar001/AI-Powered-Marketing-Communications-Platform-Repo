package edu.gannon.cis.studio.template;

import java.awt.AlphaComposite;
import java.awt.Color;
import java.awt.Composite;
import java.awt.Font;
import java.awt.FontFormatException;
import java.awt.GradientPaint;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.font.FontRenderContext;
import java.awt.font.LineMetrics;
import java.awt.font.TextAttribute;
import java.awt.font.TextLayout;
import java.awt.geom.Rectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import javax.imageio.ImageIO;

/**
 * Draws a saved design (template_instance.document) as a PNG with Java 2D. The server is the source of truth for the
 * final image: the approver, the public CIS News site and the downloaded PNG all come from here, so locks, image rules
 * and contrast are enforceable. Uses the bundled Roboto Condensed (same files the dashboard uses), the grid formula from
 * TEMPLATE_SYSTEM.md §9.2, and the same text-fit rule as lib-template.js: the largest size between the style's minPx and
 * maxPx at which the text fits its box without breaking a word.
 */
public final class DesignRenderer {
    static { System.setProperty("java.awt.headless", "true"); }

    /** Where photos and logos come from. The service reads them from disk; tests pass in-memory images. */
    public interface Images {
        BufferedImage photo(long assetId);
        BufferedImage logo(String ref);   // "builtin:gu-lockup", "builtin:gu-mark" or "asset:<id>"
    }

    /** The font size a text element was drawn at, and whether it still overflowed at its smallest allowed size. */
    public record Fit(int px, boolean overflow) {}

    public record Result(byte[] png, Map<String, Fit> fits) {}

    private static final int[] WEIGHTS = {400, 500, 600, 700, 800};
    private static final Map<Integer, Font> BASE = new HashMap<>();
    private static final FontRenderContext FRC = new FontRenderContext(null, true, true);

    static synchronized Font base(int weight) {
        int best = WEIGHTS[0];
        for (int w : WEIGHTS) if (Math.abs(w - weight) < Math.abs(best - weight)) best = w;
        final int pick = best;
        return BASE.computeIfAbsent(pick, w -> {
            try (InputStream in = DesignRenderer.class.getResourceAsStream("/fonts/RobotoCondensed-" + w + ".ttf")) {
                if (in == null) return new Font(Font.SANS_SERIF, w >= 600 ? Font.BOLD : Font.PLAIN, 12);
                return Font.createFont(Font.TRUETYPE_FONT, in);
            } catch (IOException | FontFormatException e) {
                return new Font(Font.SANS_SERIF, w >= 600 ? Font.BOLD : Font.PLAIN, 12);
            }
        });
    }

    static Font font(Map<String, Object> style, double px) {
        Map<TextAttribute, Object> attrs = new HashMap<>();
        attrs.put(TextAttribute.SIZE, (float) px);
        double tracking = J.num(style, "tracking", 0);
        if (tracking != 0) attrs.put(TextAttribute.TRACKING, (float) tracking);
        return base(J.integer(style, "weight", 400)).deriveFont(attrs);
    }

    static String cased(Map<String, Object> style, String s) {
        return "upper".equals(J.str(style, "case")) ? s.toUpperCase(Locale.ROOT) : s;
    }

    static double width(String s, Font f) {
        if (s == null || s.isEmpty()) return 0;
        return new TextLayout(s, f, FRC).getAdvance();
    }

    // ---------------------------------------------------------------- geometry
    /** Grid units -> pixels (TEMPLATE_SYSTEM.md §9.2), extended to the canvas edge on the element's bleed sides. */
    public static Rectangle2D.Double box(Map<String, Object> format, Map<String, Object> el) {
        Map<String, Object> s = J.map(format, "safe");
        double W = J.num(format, "width", 1080), H = J.num(format, "height", 1080);
        double sl = J.num(s, "left", 0), sr = J.num(s, "right", 0), st = J.num(s, "top", 0), sb = J.num(s, "bottom", 0);
        double cw = (W - sl - sr) / J.num(format, "cols", 12), ch = (H - st - sb) / J.num(format, "rows", 12);
        Map<String, Object> b = J.map(el, "box");
        double x = sl + J.num(b, "c", 0) * cw, y = st + J.num(b, "r", 0) * ch, w = J.num(b, "w", 1) * cw, h = J.num(b, "h", 1) * ch;
        List<Object> bleed = J.list(el, "bleed");
        if (bleed.contains("left")) { w += x; x = 0; }
        if (bleed.contains("top")) { h += y; y = 0; }
        if (bleed.contains("right")) w = W - x;
        if (bleed.contains("bottom")) h = H - y;
        return new Rectangle2D.Double(x, y, w, h);
    }

    // ---------------------------------------------------------------- text layout (shared by drawing and fitting)
    /** One laid-out line: its text, font and color, and whether it is a label line. */
    record Line(String text, Font font, Color color, double height, double gapAfter) {}

    /** A laid-out text block at one size. */
    record Block(List<Line> lines, double height, double width, boolean wordTooLong, List<Column> columns) {}

    /** Columns layout (details side by side): each column is a label over a value. */
    record Column(Line label, Line value, double width) {}

    private static List<String> wrap(String text, Font f, double maxW, boolean[] tooLong) {
        return wrap(text, f, maxW, tooLong, false);
    }

    /** Word wrap; with nowrap (eyebrows, CTAs, labels) the text stays on one line and must shrink to fit instead. */
    private static List<String> wrap(String text, Font f, double maxW, boolean[] tooLong, boolean nowrap) {
        if (nowrap) {
            String one = text.replace('\n', ' ').trim();
            if (width(one, f) > maxW + 0.5) tooLong[0] = true;
            return new ArrayList<>(List.of(one));
        }
        List<String> out = new ArrayList<>();
        for (String para : text.split("\n", -1)) {
            String[] words = para.trim().isEmpty() ? new String[0] : para.trim().split(" +");
            StringBuilder cur = new StringBuilder();
            for (String w : words) {
                if (width(w, f) > maxW + 0.5) tooLong[0] = true;
                String next = cur.length() == 0 ? w : cur + " " + w;
                if (cur.length() > 0 && width(next, f) > maxW + 0.5) { out.add(cur.toString()); cur = new StringBuilder(w); }
                else cur = new StringBuilder(next);
            }
            out.add(cur.toString());
        }
        return out;
    }

    static Block layout(Map<String, Object> el, Map<String, Object> tokens, double px, double maxW) {
        Map<String, Object> styles = J.map(tokens, "styles"), colors = J.map(tokens, "colors");
        Map<String, Object> st = J.map(styles, J.str(el, "style", ""));
        Color color = color(colors, J.str(el, "color"));
        Font f = font(st, px);
        double lh = px * J.num(st, "lineHeight", 1.15);
        boolean[] tooLong = {false};
        List<Line> lines = new ArrayList<>();
        if (el.containsKey("items")) {
            List<Object> items = J.list(el, "items");
            Map<String, Object> labelSt = J.map(styles, J.str(st, "labelStyle", "label"));
            Color labelColor = color(colors, J.str(el, "labelColor", J.str(el, "color")));
            double lpx = J.num(labelSt, "px", 19);
            Font lf = font(labelSt, lpx);
            double llh = lpx * J.num(labelSt, "lineHeight", 1.0);
            if (J.bool(st, "labelled") && J.bool(st, "columns")) {
                List<Column> cols = new ArrayList<>();
                double total = 0, gap = J.num(st, "colGap", 1.4) * px;
                for (int i = 0; i < items.size(); i++) {
                    Map<String, Object> it = J.map(items.get(i));
                    String lab = cased(labelSt, J.str(it, "label", "")), val = cased(st, J.str(it, "value", ""));
                    double cw = Math.max(width(lab, lf), width(val, f));
                    cols.add(new Column(new Line(lab, lf, labelColor, llh, lpx * 0.2), new Line(val, f, color, lh, 0), cw));
                    total += cw + (i > 0 ? gap : 0);
                }
                return new Block(List.of(), cols.isEmpty() ? 0 : llh + lpx * 0.2 + lh, total, false, cols);
            }
            if (J.bool(st, "labelled")) {
                double gap = J.num(st, "gap", 0.35) * px;
                for (int i = 0; i < items.size(); i++) {
                    Map<String, Object> it = J.map(items.get(i));
                    String lab = cased(labelSt, J.str(it, "label", ""));
                    if (width(lab, lf) > maxW + 0.5) tooLong[0] = true;
                    lines.add(new Line(lab, lf, labelColor, llh, lpx * 0.2));
                    List<String> vals = wrap(cased(st, J.str(it, "value", "")), f, maxW, tooLong);
                    for (int k = 0; k < vals.size(); k++)
                        lines.add(new Line(vals.get(k), f, color, lh, k == vals.size() - 1 && i < items.size() - 1 ? gap : 0));
                }
            } else {
                String joiner = J.str(st, "joiner", "<br>");
                String sep = joiner.contains("<br>") ? "\n" : joiner.replace("&nbsp;", " ");
                List<String> vals = new ArrayList<>();
                for (Object o : items) vals.add(J.str(J.map(o), "value", ""));
                String text = String.join(sep, vals);
                for (String s : wrap(cased(st, text), f, maxW, tooLong)) lines.add(new Line(s, f, color, lh, 0));
            }
        } else {
            for (String s : wrap(cased(st, J.str(el, "text", "")), f, maxW, tooLong, J.bool(st, "nowrap"))) lines.add(new Line(s, f, color, lh, 0));
        }
        double h = 0, w = 0;
        for (Line l : lines) { h += l.height() + l.gapAfter(); w = Math.max(w, width(l.text(), l.font())); }
        return new Block(lines, h, w, tooLong[0], null);
    }

    /** Largest size that fits (minPx..maxPx); overflow = it does not fit even at minPx. */
    static Fit fit(Map<String, Object> el, Map<String, Object> tokens, Rectangle2D.Double b) {
        Map<String, Object> st = J.map(J.map(tokens, "styles"), J.str(el, "style", ""));
        int max = J.integer(st, "maxPx", 40), min = Math.min(max, J.integer(st, "minPx", 16));
        for (int px = max; px >= min; px--) {
            Block bl = layout(el, tokens, px, b.width);
            if (bl.height() <= b.height + 0.5 && bl.width() <= b.width + 0.5 && !bl.wordTooLong()) return new Fit(px, false);
        }
        return new Fit(min, true);
    }

    // ---------------------------------------------------------------- drawing
    public static Result render(Map<String, Object> doc, Images images) {
        Map<String, Object> fmt = J.map(doc, "format"), tokens = J.map(doc, "tokens"), colors = J.map(tokens, "colors");
        int W = J.integer(fmt, "width", 1080), H = J.integer(fmt, "height", 1080);
        BufferedImage img = new BufferedImage(W, H, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        Map<String, Fit> fits = new LinkedHashMap<>();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_FRACTIONALMETRICS, RenderingHints.VALUE_FRACTIONALMETRICS_ON);
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setRenderingHint(RenderingHints.KEY_RENDERING, RenderingHints.VALUE_RENDER_QUALITY);
            g.setColor(color(colors, J.str(J.map(doc, "background"), "color", "paper")));
            g.fillRect(0, 0, W, H);
            for (Object o : J.list(doc, "elements")) {
                Map<String, Object> el = J.map(o);
                if (J.bool(el, "hidden")) continue;
                Rectangle2D.Double b = box(fmt, el);
                switch (J.str(el, "type", "")) {
                    case "image" -> drawImage(g, el, b, images);
                    case "shape" -> drawShape(g, el, b, tokens);
                    case "logo" -> drawLogo(g, el, b, tokens, images);
                    case "text" -> fits.put(J.str(el, "id"), drawText(g, el, b, tokens));
                    default -> { }
                }
            }
        } finally {
            g.dispose();
        }
        try (ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            ImageIO.write(img, "png", out);
            return new Result(out.toByteArray(), fits);
        } catch (IOException e) {
            throw new IllegalStateException("Could not write the PNG", e);
        }
    }

    /** Fit results without drawing, for validating a design the editor is about to save. */
    public static Map<String, Fit> measure(Map<String, Object> doc) {
        Map<String, Object> fmt = J.map(doc, "format"), tokens = J.map(doc, "tokens");
        Map<String, Fit> fits = new LinkedHashMap<>();
        for (Object o : J.list(doc, "elements")) {
            Map<String, Object> el = J.map(o);
            if (!"text".equals(J.str(el, "type")) || J.bool(el, "hidden")) continue;
            fits.put(J.str(el, "id"), fit(el, tokens, box(fmt, el)));
        }
        return fits;
    }

    private static Fit drawText(Graphics2D g, Map<String, Object> el, Rectangle2D.Double b, Map<String, Object> tokens) {
        Fit fit = fit(el, tokens, b);
        Block bl = layout(el, tokens, fit.px(), b.width);
        String valign = J.str(el, "valign", "top"), align = J.str(el, "align", "left");
        double y = switch (valign) {
            case "middle" -> b.y + (b.height - bl.height()) / 2;
            case "bottom" -> b.y + b.height - bl.height();
            default -> b.y;
        };
        Shape oldClip = g.getClip();
        if (bl.columns() != null) {
            double x = align.equals("right") ? b.x + b.width - bl.width() : align.equals("center") ? b.x + (b.width - bl.width()) / 2 : b.x;
            double gap = J.num(J.map(J.map(tokens, "styles"), J.str(el, "style", "")), "colGap", 1.4) * fit.px();
            for (Column c : bl.columns()) {
                drawLine(g, c.label(), x, y, c.width(), "left");
                drawLine(g, c.value(), x, y + c.label().height() + c.label().gapAfter(), c.width(), "left");
                x += c.width() + gap;
            }
        } else {
            for (Line l : bl.lines()) {
                drawLine(g, l, b.x, y, b.width, align);
                y += l.height() + l.gapAfter();
            }
        }
        g.setClip(oldClip);
        return fit;
    }

    private static void drawLine(Graphics2D g, Line l, double x, double top, double w, String align) {
        if (l.text().isEmpty()) return;
        LineMetrics lm = l.font().getLineMetrics(l.text(), FRC);
        double baseline = top + (l.height() - (lm.getAscent() + lm.getDescent())) / 2 + lm.getAscent();
        double tw = width(l.text(), l.font());
        double tx = align.equals("right") ? x + w - tw : align.equals("center") ? x + (w - tw) / 2 : x;
        g.setColor(l.color());
        new TextLayout(l.text(), l.font(), g.getFontRenderContext()).draw(g, (float) tx, (float) baseline);
    }

    private static void drawShape(Graphics2D g, Map<String, Object> el, Rectangle2D.Double b, Map<String, Object> tokens) {
        Map<String, Object> fill = J.map(el, "fill");
        Color c = color(J.map(tokens, "colors"), J.str(fill, "color"));
        float op = (float) J.num(fill, "opacity", 1.0);
        Composite old = g.getComposite();
        if ("line".equals(J.str(el, "shape"))) {
            double wt = fill.get("weight") == null ? J.num(J.map(tokens, "spacing"), "rule", 3) : J.num(fill, "weight", 3);
            double len = J.num(el, "length", 1.0);
            String edge = J.str(el, "edge", "top");
            Rectangle2D.Double r = switch (edge) {
                case "bottom" -> new Rectangle2D.Double(b.x, b.y + b.height - wt, b.width * len, wt);
                case "left" -> new Rectangle2D.Double(b.x, b.y, wt, b.height * len);
                case "right" -> new Rectangle2D.Double(b.x + b.width - wt, b.y, wt, b.height * len);
                default -> new Rectangle2D.Double(b.x, b.y, b.width * len, wt);
            };
            g.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, op));
            g.setColor(c);
            g.fill(r);
        } else if ("to-top".equals(J.str(fill, "gradient"))) {
            Color solid = new Color(c.getRed(), c.getGreen(), c.getBlue(), Math.round(op * 255));
            Color clear = new Color(c.getRed(), c.getGreen(), c.getBlue(), 0);
            g.setPaint(new GradientPaint((float) b.x, (float) (b.y + b.height), solid, (float) b.x, (float) b.y, clear));
            g.fill(b);
        } else {
            g.setComposite(AlphaComposite.getInstance(AlphaComposite.SRC_OVER, op));
            g.setColor(c);
            g.fill(b);
        }
        g.setComposite(old);
    }

    /** object-fit: cover, positioned at the focal point, then zoomed around it (the same maths as the editor's CSS). */
    private static void drawImage(Graphics2D g, Map<String, Object> el, Rectangle2D.Double b, Images images) {
        Map<String, Object> image = J.map(el, "image"), crop = J.map(image, "crop");
        Object id = image.get("assetId");
        BufferedImage photo = id instanceof Number n && images != null ? images.photo(n.longValue()) : null;
        Shape oldClip = g.getClip();
        g.clip(b);
        if (photo == null) {
            g.setColor(new Color(0x8E8E94));
            g.fill(b);
            g.setColor(new Color(0xF2F2F2));
            Font f = font(J.of("weight", 700, "tracking", 0.12), Math.max(14, Math.min(28, b.width / 12)));
            String label = "ADD PHOTO";
            double tw = width(label, f);
            new TextLayout(label, f, g.getFontRenderContext()).draw(g, (float) (b.x + (b.width - tw) / 2), (float) (b.y + b.height / 2 + f.getSize2D() / 3));
        } else {
            double fx = J.num(crop, "x", 0.5), fy = J.num(crop, "y", 0.5), zoom = Math.max(1, J.num(crop, "zoom", 1));
            double s = Math.max(b.width / photo.getWidth(), b.height / photo.getHeight());
            double dw = photo.getWidth() * s, dh = photo.getHeight() * s;
            double ox = (b.width - dw) * fx, oy = (b.height - dh) * fy;
            double cx = b.width * fx, cy = b.height * fy;
            double x = b.x + cx + (ox - cx) * zoom, y = b.y + cy + (oy - cy) * zoom;
            g.drawImage(photo, (int) Math.round(x), (int) Math.round(y), (int) Math.round(dw * zoom), (int) Math.round(dh * zoom), null);
        }
        g.setClip(oldClip);
    }

    private static void drawLogo(Graphics2D g, Map<String, Object> el, Rectangle2D.Double b, Map<String, Object> tokens, Images images) {
        String variant = J.str(el, "variant", "onDark");
        String ref = J.str(J.map(tokens, "logos"), variant, variant.equals("onLight") ? "builtin:gu-mark" : "builtin:gu-lockup");
        BufferedImage logo = images == null ? null : images.logo(ref);
        if (logo == null) logo = builtin(ref);
        if (logo == null) return;
        double h = Math.min(J.num(el, "heightPx", 48), b.height), w = logo.getWidth() * h / logo.getHeight();
        if (w > b.width) { w = b.width; h = logo.getHeight() * w / logo.getWidth(); }
        String align = J.str(el, "align", "left"), valign = J.str(el, "valign", "bottom");
        double x = align.equals("right") ? b.x + b.width - w : align.equals("center") ? b.x + (b.width - w) / 2 : b.x;
        double y = valign.equals("top") ? b.y : valign.equals("middle") ? b.y + (b.height - h) / 2 : b.y + b.height - h;
        g.drawImage(logo, (int) Math.round(x), (int) Math.round(y), (int) Math.round(w), (int) Math.round(h), null);
    }

    private static final Map<String, BufferedImage> BUILTIN = new HashMap<>();

    /** The Gannon marks shipped with the app: the lockup (white wordmark, for dark backgrounds) and the GU circle. */
    public static synchronized BufferedImage builtin(String ref) {
        String file = switch (ref == null ? "" : ref) {
            case "builtin:gu-lockup" -> "/template/gu-lockup-ondark.png";
            case "builtin:gu-mark" -> "/template/gu-mark.png";
            default -> null;
        };
        if (file == null) return null;
        return BUILTIN.computeIfAbsent(file, f -> {
            try (InputStream in = DesignRenderer.class.getResourceAsStream(f)) { return in == null ? null : ImageIO.read(in); }
            catch (IOException e) { return null; }
        });
    }

    static Color color(Map<String, Object> colors, String token) {
        String hex = J.str(colors, token == null ? "" : token);
        try { double[] c = Contrast.rgb(hex); return new Color((float) c[0], (float) c[1], (float) c[2]); }
        catch (IllegalArgumentException e) { return Color.MAGENTA; }   // an unknown token is visible, never silent
    }
}
