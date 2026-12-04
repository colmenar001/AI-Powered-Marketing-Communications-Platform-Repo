package edu.gannon.cis.studio.graphics;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.awt.image.BufferedImage;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;

class GraphicRendererTest {
    private final GraphicRenderer renderer = new GraphicRenderer();

    @Test void rendersAPngAtTheExactChannelSize() throws Exception {
        byte[] png = renderer.render("Achievement", "Student wins national award for research", null, 1200, 630);
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(png));
        assertEquals(1200, img.getWidth());
        assertEquals(630, img.getHeight());
        assertEquals(0x97002E, img.getRGB(5, 5) & 0xFFFFFF, "locked maroon background");
        assertEquals(0xFBAF3F, img.getRGB(5, 625) & 0xFFFFFF, "locked gold footer bar");
    }

    @Test void placesTheContributorsPhotoInsideTheCircle() throws Exception {
        var photo = new BufferedImage(200, 200, BufferedImage.TYPE_INT_RGB);
        var g = photo.createGraphics(); g.setColor(java.awt.Color.GREEN); g.fillRect(0, 0, 200, 200); g.dispose();
        var out = new ByteArrayOutputStream(); ImageIO.write(photo, "png", out);
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(renderer.render("Photo Feature", "Hi", out.toByteArray(), 1200, 630)));
        assertEquals(0x00FF00, img.getRGB(1000, 250) & 0xFFFFFF);
    }

    @Test void aVeryLongHeadlineStillRenders() {
        assertDoesNotThrow(() -> renderer.render("Quote Card", "word ".repeat(200), null, 1200, 630));
    }

    @Test void instagramTemplateRendersASquarePngWithPhoto() throws Exception {
        var photo = new BufferedImage(200, 200, BufferedImage.TYPE_INT_RGB);
        var g = photo.createGraphics(); g.setColor(java.awt.Color.GREEN); g.fillRect(0, 0, 200, 200); g.dispose();
        var out = new ByteArrayOutputStream(); ImageIO.write(photo, "png", out);
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(renderer.render("Instagram Spotlight", "Smaller AI models, smarter devices", out.toByteArray(), 1080, 1080)));
        assertEquals(1080, img.getWidth());
        assertEquals(1080, img.getHeight());
        assertEquals(0x97002E, img.getRGB(5, 5) & 0xFFFFFF, "locked maroon background");
        assertEquals(0xFBAF3F, img.getRGB(5, 1075) & 0xFFFFFF, "locked gold footer bar");
        assertEquals(0x00FF00, img.getRGB(540, 300) & 0xFFFFFF, "photo circle in the middle");
    }

    // ------------------------------------------------------------ templates are data: each design comes from the spec
    private static byte[] greenPhoto() throws Exception {
        var photo = new BufferedImage(200, 200, BufferedImage.TYPE_INT_RGB);
        var g = photo.createGraphics(); g.setColor(java.awt.Color.GREEN); g.fillRect(0, 0, 200, 200); g.dispose();
        var out = new ByteArrayOutputStream(); ImageIO.write(photo, "png", out);
        return out.toByteArray();
    }

    private static TemplateSpec spec(String layout, int w, int h) {
        return new TemplateSpec("Any Template", w, h, layout, "#112233", "#FFCC00", "#FFFFFF", "My own footer", "circle");
    }

    @Test void theBackgroundAccentAndSizeComeFromTheTemplate() throws Exception {
        BufferedImage img = ImageIO.read(new ByteArrayInputStream(renderer.render(spec("photo-right", 900, 500), "Hello", null)));
        assertEquals(900, img.getWidth());
        assertEquals(500, img.getHeight());
        assertEquals(0x112233, img.getRGB(5, 5) & 0xFFFFFF, "background color from the template");
        assertEquals(0xFFCC00, img.getRGB(5, 495) & 0xFFFFFF, "accent color footer bar from the template");
    }

    @Test void everyLayoutPutsThePhotoWhereItBelongs() throws Exception {
        // photo-right: right of centre. photo-left: left of centre. photo-top: centered horizontally, upper half.
        var right = ImageIO.read(new ByteArrayInputStream(renderer.render(spec("photo-right", 1200, 630), "Hi", greenPhoto())));
        var left = ImageIO.read(new ByteArrayInputStream(renderer.render(spec("photo-left", 1200, 630), "Hi", greenPhoto())));
        var top = ImageIO.read(new ByteArrayInputStream(renderer.render(spec("photo-top", 1080, 1080), "Hi", greenPhoto())));
        assertEquals(0x00FF00, right.getRGB(950, 250) & 0xFFFFFF, "photo-right");
        assertNotEquals(0x00FF00, right.getRGB(250, 250) & 0xFFFFFF);
        assertEquals(0x00FF00, left.getRGB(250, 250) & 0xFFFFFF, "photo-left");
        assertNotEquals(0x00FF00, left.getRGB(950, 250) & 0xFFFFFF);
        assertEquals(0x00FF00, top.getRGB(540, 300) & 0xFFFFFF, "photo-top");
    }

    @Test void textOnlyDrawsNoPhotoEvenWhenOneIsGiven() throws Exception {
        var img = ImageIO.read(new ByteArrayInputStream(renderer.render(spec("text-only", 1080, 1080), "A short quote", greenPhoto())));
        for (int x = 0; x < 1080; x += 20) for (int y = 0; y < 1080; y += 20) assertNotEquals(0x00FF00, img.getRGB(x, y) & 0xFFFFFF);
    }

    @Test void aSquarePhotoShapeFillsTheCorner() throws Exception {
        var circle = new TemplateSpec("T", 1200, 630, "photo-right", "#112233", "#FFCC00", "#FFFFFF", "F", "circle");
        var square = new TemplateSpec("T", 1200, 630, "photo-right", "#112233", "#FFCC00", "#FFFFFF", "F", "square");
        int x = 1200 - 72 - 372 + 12, y = (630 - 94 - 372) / 2 + 12;   // just inside the top-left corner of the photo box
        assertNotEquals(0x00FF00, ImageIO.read(new ByteArrayInputStream(renderer.render(circle, "Hi", greenPhoto()))).getRGB(x, y) & 0xFFFFFF, "corner of a circle is empty");
        assertEquals(0x00FF00, ImageIO.read(new ByteArrayInputStream(renderer.render(square, "Hi", greenPhoto()))).getRGB(x, y) & 0xFFFFFF, "corner of a square is photo");
    }

    @Test void veryDifferentSizesAndLongTextStillRender() {
        for (int[] size : new int[][] {{600, 200}, {1080, 1350}, {1200, 627}, {3000, 3000}, {100, 100}})
            for (String layout : TemplateSpec.LAYOUTS)
                assertDoesNotThrow(() -> renderer.render(new TemplateSpec("A very long template name that needs to shrink to fit", size[0], size[1], layout, "#000000", "#FFFFFF", "#FFFFFF",
                    "x".repeat(80), "circle"), "word ".repeat(200), null), layout + " " + size[0] + "x" + size[1]);
    }

    @Test void aBadColorInTheDatabaseFallsBackToTheDefault() {
        var row = new java.util.HashMap<String, Object>();
        row.put("name", "T"); row.put("width", 1200); row.put("height", 630); row.put("layout", "nonsense");
        row.put("bg_color", "red"); row.put("accent_color", null); row.put("text_color", "#12"); row.put("footer_text", null); row.put("photo_shape", "triangle");
        var s = TemplateSpec.fromRow(row);
        assertEquals("photo-right", s.layout());
        assertEquals(TemplateSpec.BG, s.bgColor());
        assertEquals(TemplateSpec.ACCENT, s.accentColor());
        assertEquals(TemplateSpec.TEXT, s.textColor());
        assertEquals(TemplateSpec.FOOTER, s.footerText());
        assertEquals("circle", s.photoShape());
    }
}
