package edu.gannon.cis.studio.graphics;

import java.awt.BasicStroke;
import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.Shape;
import java.awt.geom.Ellipse2D;
import java.awt.geom.RoundRectangle2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import javax.imageio.ImageIO;
import org.springframework.stereotype.Component;

/**
 * Fills a template with a draft headline and the contributor's photo, using Java 2D and ImageIO, and writes a PNG at the
 * exact size the template asks for. Nothing about a template is written in this class: the size, layout, colors, footer
 * text and photo shape all come from the template's row (see {@link TemplateSpec}), so Marketing can add as many
 * different templates as it needs. Only the headline and photo change per post. The AI never makes images.
 *
 * Layouts: photo-right and photo-left (wide images), photo-top (square or tall images), text-only (no photo).
 */
@Component
public class GraphicRenderer {
    static { System.setProperty("java.awt.headless", "true"); }

    private static final Color DARK = new Color(0x3A0F19);

    /** Draws with the default design for this size. Used by tests and by callers that only know a name and a size. */
    public byte[] render(String templateName, String headline, byte[] photo, int width, int height) {
        return render(TemplateSpec.defaults(templateName, width, height), headline, photo);
    }

    public byte[] render(TemplateSpec t, String headline, byte[] photo) {
        int w = t.width(), h = t.height();
        BufferedImage img = new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setColor(t.bg());
            g.fillRect(0, 0, w, h);

            String layout = t.layout();
            boolean centered = layout.equals("photo-top") || layout.equals("text-only");
            boolean wide = w >= h * 1.3;
            int footerH = Math.round(h * (wide ? 0.15f : 0.10f)), usableH = h - footerH, margin = w * 6 / 100;
            String name = (t.name() == null ? "" : t.name()).toUpperCase();
            String headlineText = (headline == null ? "" : headline).toUpperCase();

            // The template name line, in the accent color. Long names shrink to fit.
            int nameSize = w * (centered ? 30 : 26) / 1000;
            g.setColor(t.accent());
            g.setFont(fit(g, name, nameSize, w - 2 * margin));
            FontMetrics nf = g.getFontMetrics();
            int nameY = h * (centered ? 9 : 20) / 100;

            // Geometry of the photo and the headline block, per layout.
            int d = 0, photoX = 0, photoY = 0, textX = margin, textW = w - 2 * margin, headY;
            int headSize = w * (centered ? 58 : 46) / 1000;
            switch (layout) {
                case "photo-right" -> {
                    d = Math.min(w * 31 / 100, usableH * 78 / 100);
                    photoX = w - margin - d; photoY = (usableH - d) / 2;
                    textW = photoX - margin - w * 5 / 100; headY = h * 34 / 100;
                }
                case "photo-left" -> {
                    d = Math.min(w * 31 / 100, usableH * 78 / 100);
                    photoX = margin; photoY = (usableH - d) / 2;
                    textX = photoX + d + w * 5 / 100; textW = w - textX - margin; headY = h * 34 / 100;
                }
                case "photo-top" -> {
                    d = Math.min(w * 38 / 100, usableH * 42 / 100);
                    photoX = (w - d) / 2; photoY = h * 13 / 100;
                    textX = (w - w * 84 / 100) / 2; textW = w * 84 / 100; headY = photoY + d + h * 10 / 100;
                }
                default -> {   // text-only: the headline is centered in the free space under the name
                    headSize = w * 75 / 1000; textX = (w - w * 84 / 100) / 2; textW = w * 84 / 100; headY = 0;
                }
            }

            g.drawString(name, centered ? (w - nf.stringWidth(name)) / 2 : textX, nameY);

            // The headline: wrapped, centered or left aligned, never taller than the free space.
            g.setColor(t.text());
            // A long headline shrinks (down to 55% of the base size) before any words are cut off with "…".
            int pad = h * 4 / 100, top = h * 18 / 100, free = usableH - pad - top;
            int size = Math.max(8, headSize), floor = Math.max(8, headSize * 55 / 100);
            FontMetrics fm; int lineH, maxLines; List<String> lines;
            while (true) {
                g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, size));
                fm = g.getFontMetrics();
                lineH = (int) (fm.getHeight() * 1.05);
                lines = wrap(headlineText, fm, textW);
                maxLines = layout.equals("text-only") ? Math.max(1, Math.min(6, free / lineH))
                        : Math.max(1, Math.min(6, (usableH - pad - headY) / lineH + 1));
                if (lines.size() <= maxLines || size <= floor) break;
                size = Math.max(floor, size - Math.max(1, size / 12));
            }
            if (layout.equals("text-only")) {
                int shown = Math.min(lines.size(), maxLines);
                headY = top + (free - shown * lineH) / 2 + fm.getAscent();
            }
            int y = headY;
            for (int i = 0; i < Math.min(lines.size(), maxLines); i++) {
                String line = lines.get(i);
                if (i == maxLines - 1 && lines.size() > maxLines) line = line.replaceAll("\\s*\\S*$", "") + "…";
                g.drawString(line, centered ? textX + (textW - fm.stringWidth(line)) / 2 : textX, y);
                y += lineH;
            }

            if (d > 0) drawPhoto(g, t, photo, photoX, photoY, d, w);

            // Footer bar in the accent color, with text that is dark or light depending on the accent.
            g.setColor(t.accent());
            g.fillRect(0, h - footerH, w, footerH);
            g.setColor(luminance(t.accent()) > 0.5 ? DARK : Color.WHITE);
            g.setFont(fit(g, t.footerText(), w * 23 / 1000, w - 2 * margin));
            FontMetrics bf = g.getFontMetrics();
            String footer = t.footerText() == null ? "" : t.footerText();
            g.drawString(footer, centered ? (w - bf.stringWidth(footer)) / 2 : margin, h - footerH / 2 + bf.getAscent() / 3);
        } finally {
            g.dispose();
        }
        try (var out = new ByteArrayOutputStream()) {
            ImageIO.write(img, "png", out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new IllegalStateException("Could not write the PNG", e);
        }
    }

    /** The contributor's photo cropped to a centered square, or a dashed placeholder when there is none. */
    private void drawPhoto(Graphics2D g, TemplateSpec t, byte[] photo, int x, int y, int d, int w) {
        Shape shape = t.photoShape().equals("square") ? new RoundRectangle2D.Double(x, y, d, d, d * 0.08, d * 0.08) : new Ellipse2D.Double(x, y, d, d);
        Color ink = t.text();
        BufferedImage photoImg = readImage(photo);
        if (photoImg != null) {
            var oldClip = g.getClip();
            g.setClip(shape);
            int side = Math.min(photoImg.getWidth(), photoImg.getHeight());
            g.drawImage(photoImg.getSubimage((photoImg.getWidth() - side) / 2, (photoImg.getHeight() - side) / 2, side, side), x, y, d, d, null);
            g.setClip(oldClip);
            g.setColor(ink);
            g.setStroke(new BasicStroke(Math.max(2, w / 300f)));
            g.draw(shape);
        } else {
            g.setColor(new Color(ink.getRed(), ink.getGreen(), ink.getBlue(), 40));
            g.fill(shape);
            g.setColor(new Color(ink.getRed(), ink.getGreen(), ink.getBlue(), 180));
            float stroke = Math.max(2, w / 300f);
            g.setStroke(new BasicStroke(stroke, BasicStroke.CAP_BUTT, BasicStroke.JOIN_MITER, 10, new float[] {stroke * 4, stroke * 3.5f}, 0));
            g.draw(shape);
            g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, Math.max(8, w * 26 / 1000)));
            FontMetrics pf = g.getFontMetrics();
            String label = "Photo placeholder";
            g.drawString(label, x + (d - pf.stringWidth(label)) / 2, y + d / 2 + pf.getAscent() / 3);
        }
    }

    /** A bold font that is as large as possible up to baseSize and still fits maxWidth (never below 8 pixels). */
    private static Font fit(Graphics2D g, String text, int baseSize, int maxWidth) {
        int size = Math.max(8, baseSize);
        Font f = new Font(Font.SANS_SERIF, Font.BOLD, size);
        while (size > 8 && text != null && g.getFontMetrics(f).stringWidth(text) > maxWidth) f = new Font(Font.SANS_SERIF, Font.BOLD, --size);
        return f;
    }

    private static double luminance(Color c) {
        return (0.2126 * c.getRed() + 0.7152 * c.getGreen() + 0.0722 * c.getBlue()) / 255.0;
    }

    private static BufferedImage readImage(byte[] bytes) {
        if (bytes == null) return null;
        try { return ImageIO.read(new ByteArrayInputStream(bytes)); } catch (IOException e) { return null; }
    }

    static List<String> wrap(String text, FontMetrics fm, int maxWidth) {
        List<String> lines = new ArrayList<>();
        StringBuilder cur = new StringBuilder();
        for (String word : text.trim().split("\\s+")) {
            String next = cur.isEmpty() ? word : cur + " " + word;
            if (!cur.isEmpty() && fm.stringWidth(next) > maxWidth) { lines.add(cur.toString()); cur = new StringBuilder(word); }
            else cur = new StringBuilder(next);
        }
        if (!cur.isEmpty()) lines.add(cur.toString());
        return lines;
    }
}
