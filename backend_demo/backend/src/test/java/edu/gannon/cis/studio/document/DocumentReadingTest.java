package edu.gannon.cis.studio.document;

import static org.junit.jupiter.api.Assertions.*;

import java.io.ByteArrayOutputStream;
import java.nio.charset.StandardCharsets;
import java.util.List;
import java.util.zip.ZipEntry;
import java.util.zip.ZipOutputStream;
import org.junit.jupiter.api.Test;

class DocumentReadingTest {
    private final OfficeTextReader reader = new OfficeTextReader();

    private static byte[] zip(String name, String content) throws Exception {
        var out = new ByteArrayOutputStream();
        try (var z = new ZipOutputStream(out)) {
            z.putNextEntry(new ZipEntry(name));
            z.write(content.getBytes(StandardCharsets.UTF_8));
            z.closeEntry();
        }
        return out.toByteArray();
    }

    @Test void readsDocxParagraphs() throws Exception {
        byte[] docx = zip("word/document.xml", "<w:document><w:body><w:p><w:r><w:t>Hello &amp; welcome</w:t></w:r></w:p><w:p><w:r><w:t>Second line</w:t></w:r></w:p></w:body></w:document>");
        String text = String.join("\n", reader.readDocx(docx));
        assertTrue(text.contains("Hello & welcome"));
        assertTrue(text.contains("Second line"));
    }

    @Test void readsOneStringPerPptxSlideInOrder() throws Exception {
        var out = new ByteArrayOutputStream();
        try (var z = new ZipOutputStream(out)) {
            for (int i : new int[] {2, 1}) {
                z.putNextEntry(new ZipEntry("ppt/slides/slide" + i + ".xml"));
                z.write(("<p:sld><a:p><a:t>Slide " + i + "</a:t></a:p></p:sld>").getBytes(StandardCharsets.UTF_8));
                z.closeEntry();
            }
        }
        List<String> slides = reader.readPptx(out.toByteArray());
        assertEquals(List.of("Slide 1", "Slide 2"), slides);
    }

    @Test void badDocxIsRejectedWithAFriendlyMessage() {
        assertThrows(IllegalArgumentException.class, () -> reader.readDocx("not a zip".getBytes()));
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
