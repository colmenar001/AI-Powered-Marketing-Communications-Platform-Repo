package edu.gannon.cis.studio.graphics;

import java.awt.Color;
import java.awt.Font;
import java.awt.FontMetrics;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.geom.Ellipse2D;
import java.awt.image.BufferedImage;
import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import javax.imageio.ImageIO;
import org.springframework.stereotype.Component;

/**
 * Fills Marketing's template with a draft headline and the contributor's photo, using Java 2D and ImageIO,
 * and writes a PNG at the exact channel size (1200 x 630 for the website). The logo bar, colors and fonts are locked;
 * only the headline and photo change. The AI never makes images.
 */
@Component
public class GraphicRenderer {
    static { System.setProperty("java.awt.headless", "true"); }

    private static final Color MAROON = new Color(0x97002E), GOLD = new Color(0xFBAF3F), DARK = new Color(0x3A0F19);

    public byte[] render(String templateName, String headline, byte[] photo, int width, int height) {
        BufferedImage img = new BufferedImage(width, height, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = img.createGraphics();
        try {
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_INTERPOLATION, RenderingHints.VALUE_INTERPOLATION_BICUBIC);
            g.setColor(MAROON);
            g.fillRect(0, 0, width, height);

            // Locked template name line
            g.setColor(GOLD);
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, width * 26 / 1000));
            g.drawString((templateName == null ? "" : templateName).toUpperCase(), width * 6 / 100, height * 20 / 100);

            // Editable headline, wrapped into the left 52% of the image
            g.setColor(Color.WHITE);
            Font hf = new Font(Font.SANS_SERIF, Font.BOLD, width * 46 / 1000);
            g.setFont(hf);
            FontMetrics fm = g.getFontMetrics();
            int y = height * 34 / 100, maxLines = 5;
            List<String> lines = wrap((headline == null ? "" : headline).toUpperCase(), fm, width * 52 / 100);
            for (int i = 0; i < Math.min(lines.size(), maxLines); i++) {
                String line = lines.get(i);
                if (i == maxLines - 1 && lines.size() > maxLines) line = line.replaceAll("\\s*\\S*$", "") + "…";
                g.drawString(line, width * 6 / 100, y);
                y += (int) (fm.getHeight() * 1.05);
            }

            // Photo circle: the contributor's photo, or a dashed placeholder
            int d = width * 31 / 100, px = width - width * 6 / 100 - d, py = height * 11 / 100;
            BufferedImage photoImg = readImage(photo);
            if (photoImg != null) {
                var oldClip = g.getClip();
                g.setClip(new Ellipse2D.Double(px, py, d, d));
                int side = Math.min(photoImg.getWidth(), photoImg.getHeight());
                BufferedImage square = photoImg.getSubimage((photoImg.getWidth() - side) / 2, (photoImg.getHeight() - side) / 2, side, side);
                g.drawImage(square, px, py, d, d, null);
                g.setClip(oldClip);
                g.setColor(Color.WHITE);
                g.setStroke(new java.awt.BasicStroke(3));
                g.draw(new Ellipse2D.Double(px, py, d, d));
            } else {
                g.setColor(new Color(255, 255, 255, 40));
                g.fill(new Ellipse2D.Double(px, py, d, d));
                g.setColor(new Color(255, 255, 255, 180));
                g.setStroke(new java.awt.BasicStroke(3, java.awt.BasicStroke.CAP_BUTT, java.awt.BasicStroke.JOIN_MITER, 10, new float[] {12, 10}, 0));
                g.draw(new Ellipse2D.Double(px, py, d, d));
                g.setFont(new Font(Font.SANS_SERIF, Font.PLAIN, width * 26 / 1000));
                FontMetrics pf = g.getFontMetrics();
                String t = "Photo placeholder";
                g.drawString(t, px + (d - pf.stringWidth(t)) / 2, py + d / 2 + pf.getAscent() / 3);
            }

            // Locked gold footer bar
            int bar = height * 15 / 100;
            g.setColor(GOLD);
            g.fillRect(0, height - bar, width, bar);
            g.setColor(DARK);
            g.setFont(new Font(Font.SANS_SERIF, Font.BOLD, width * 23 / 1000));
            FontMetrics bf = g.getFontMetrics();
            g.drawString("GANNON UNIVERSITY · COMPUTER AND INFORMATION SCIENCE", width * 6 / 100, height - bar / 2 + bf.getAscent() / 3);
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
