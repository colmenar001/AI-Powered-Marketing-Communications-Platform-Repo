package edu.gannon.cis.studio.graphics;

import static org.junit.jupiter.api.Assertions.*;

import edu.gannon.cis.studio.common.ApiException;
import org.junit.jupiter.api.Test;

class TemplateSpecTest {
    @Test void wideSizesGetThePhotoBesideTheTextAndSquareOnesStackIt() {
        assertEquals("photo-right", TemplateSpec.defaultLayout(1200, 630));
        assertEquals("photo-top", TemplateSpec.defaultLayout(1080, 1080));
        assertEquals("photo-top", TemplateSpec.defaultLayout(1080, 1350));
    }

    @Test void aColorMustBeSixDigitHexAndIsNormalised() {
        assertEquals("#AABBCC", TemplateSpec.color(" #aabbcc ", "#000000", "Color"));
        assertEquals("#000000", TemplateSpec.color(null, "#000000", "Color"));
        for (String bad : new String[] {"red", "#12", "#GGGGGG", "97002E", "#97002E00"})
            assertEquals(400, assertThrows(ApiException.class, () -> TemplateSpec.color(bad, "#000000", "Color")).status(), bad);
    }

    @Test void layoutAndShapeMustBeKnown() {
        assertEquals("text-only", TemplateSpec.layout("text-only", 1080, 1080));
        assertEquals(400, assertThrows(ApiException.class, () -> TemplateSpec.layout("diagonal", 1200, 630)).status());
        assertEquals("circle", TemplateSpec.shape(null));
        assertEquals(400, assertThrows(ApiException.class, () -> TemplateSpec.shape("triangle")).status());
    }

    @Test void sizesAndFooterHaveLimits() {
        assertEquals(1200, TemplateSpec.size(null, 1200, "Width"));
        assertEquals(400, assertThrows(ApiException.class, () -> TemplateSpec.size(99, 1200, "Width")).status());
        assertEquals(400, assertThrows(ApiException.class, () -> TemplateSpec.size(4001, 1200, "Width")).status());
        assertEquals(80, TemplateSpec.footer("x".repeat(80)).length());
        assertEquals(400, assertThrows(ApiException.class, () -> TemplateSpec.footer("x".repeat(81))).status());
    }
}
