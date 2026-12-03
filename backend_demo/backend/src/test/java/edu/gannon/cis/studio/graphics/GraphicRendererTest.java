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
}
