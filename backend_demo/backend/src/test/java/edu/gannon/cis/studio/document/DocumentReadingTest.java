package edu.gannon.cis.studio.document;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import org.junit.jupiter.api.Test;

class DocumentReadingTest {
    private final OfficeTextReader reader = new OfficeTextReader();

    private static byte[] docx(String... paragraphs) throws Exception {
        var out = new ByteArrayOutputStream();
        try (var d = new org.apache.poi.xwpf.usermodel.XWPFDocument()) {
            for (String p : paragraphs) d.createParagraph().createRun().setText(p);
            d.write(out);
        }
        return out.toByteArray();
    }

    @Test void readsDocxParagraphs() throws Exception {
        String text = String.join("\n", reader.readDocx(docx("Hello & welcome", "Second line")));
        assertTrue(text.contains("Hello & welcome"));
        assertTrue(text.contains("Second line"));
    }

    @Test void readsOneStringPerPptxSlideInOrder() throws Exception {
        var out = new ByteArrayOutputStream();
        try (var show = new org.apache.poi.xslf.usermodel.XMLSlideShow()) {
            for (int i : new int[] {1, 2}) {
                var box = show.createSlide().createTextBox();
                box.setAnchor(new java.awt.Rectangle(10, 10, 400, 100));
                box.setText("Slide " + i);
            }
            show.write(out);
        }
        assertEquals(List.of("Slide 1", "Slide 2"), reader.readPptx(out.toByteArray()));
    }

    @Test void badDocxIsRejectedWithAFriendlyMessage() {
        assertThrows(IllegalArgumentException.class, () -> reader.readDocx("not a zip".getBytes()));
    }

    @Test void readsDocxTables() throws Exception {
        var out = new ByteArrayOutputStream();
        try (var d = new org.apache.poi.xwpf.usermodel.XWPFDocument()) {
            d.createTable(1, 1).getRow(0).getCell(0).setText("Room 204");
            d.write(out);
        }
        assertTrue(String.join("", reader.readDocx(out.toByteArray())).contains("Room 204"));
    }

    @Test void readsTextSavedByWindows() {
        assertEquals(List.of("Caf\u00e9 night"), reader.readTxt("Caf\u00e9 night".getBytes(java.nio.charset.Charset.forName("windows-1252"))));
        byte[] utf16 = "Open house".getBytes(StandardCharsets.UTF_16);
        assertTrue(FileSignature.matches("txt", utf16));
        assertEquals(List.of("Open house"), reader.readTxt(utf16));
    }

    @Test void badDocIsRejectedWithAFriendlyMessage() {
        assertThrows(IllegalArgumentException.class, () -> reader.readDoc("not a word file".getBytes()));
    }

    @Test void longTextIsSplitIntoPages() {
        assertTrue(reader.readTxt("word ".repeat(2000).getBytes()).size() > 1);
    }

    @Test void fileSignatureRejectsMislabeledFiles() {
        assertTrue(FileSignature.matches("pdf", "%PDF-1.7 ...".getBytes()));
        assertFalse(FileSignature.matches("pdf", "MZ\u0090\u0000 program".getBytes(StandardCharsets.ISO_8859_1)));
        assertTrue(FileSignature.matches("docx", new byte[] {'P', 'K', 3, 4, 0}));
        assertFalse(FileSignature.matches("png", "%PDF-1.7".getBytes()));
        assertFalse(FileSignature.matches("txt", new byte[] {'a', 0, 'b'}));
        assertFalse(FileSignature.matches("exe", "x".getBytes()));
    }
}
