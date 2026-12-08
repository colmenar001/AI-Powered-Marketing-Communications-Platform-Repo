package edu.gannon.cis.studio.document;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.ByteBuffer;
import java.nio.charset.CharacterCodingException;
import java.nio.charset.Charset;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.concurrent.TimeUnit;
import org.apache.poi.hwpf.extractor.WordExtractor;
import org.apache.poi.xwpf.extractor.XWPFWordExtractor;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.xslf.usermodel.XMLSlideShow;
import org.apache.poi.xslf.usermodel.XSLFShape;
import org.apache.poi.xslf.usermodel.XSLFSlide;
import org.apache.poi.xslf.usermodel.XSLFTextShape;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.springframework.stereotype.Component;

/**
 * Reads text from DOC, DOCX and PPTX with Apache POI, from TXT directly, and from pictures with Tesseract.
 * Returns "pages" like PdfReader does: one per slide for PPTX, one per ~3000 characters otherwise.
 * POI's zip-bomb guard is tightened so a hostile file cannot exhaust memory.
 */
@Component
public class OfficeTextReader {
    static {
        ZipSecureFile.setMinInflateRatio(0.01);
        ZipSecureFile.setMaxEntrySize(30L * 1024 * 1024);
    }

    public List<String> readDocx(byte[] bytes) {
        try (XWPFDocument doc = new XWPFDocument(new ByteArrayInputStream(bytes))) {
            // The extractor also reads tables, headers and footers, where flyers and papers often keep facts.
            return chunk(new XWPFWordExtractor(doc).getText());
        } catch (IOException | RuntimeException e) {
            throw new IllegalArgumentException("This file could not be read as a DOCX.", e);
        }
    }

    public List<String> readPptx(byte[] bytes) {
        try (XMLSlideShow show = new XMLSlideShow(new ByteArrayInputStream(bytes))) {
            List<String> slides = new ArrayList<>();
            for (XSLFSlide slide : show.getSlides()) {
                StringBuilder sb = new StringBuilder();
                for (XSLFShape shape : slide.getShapes())
                    if (shape instanceof XSLFTextShape t) sb.append(t.getText()).append('\n');
                slides.add(sb.toString().replaceAll("[ \\t]+", " ").trim());
            }
            if (slides.isEmpty()) throw new IllegalArgumentException("This file has no slides.");
            return slides;
        } catch (IOException | RuntimeException e) {
            throw new IllegalArgumentException("This file could not be read as a PPTX.", e);
        }
    }

    /** Old Word 97-2003 files. */
    public List<String> readDoc(byte[] bytes) {
        try (WordExtractor word = new WordExtractor(new ByteArrayInputStream(bytes))) {
            return chunk(WordExtractor.stripFields(String.join("", word.getParagraphText())).replace('\r', '\n').replace('\u0007', ' '));
        } catch (IOException | RuntimeException e) {
            throw new IllegalArgumentException("This file could not be read as a DOC. Open it in Word, save it as DOCX or PDF and upload that.", e);
        }
    }

    public List<String> readTxt(byte[] bytes) {
        return chunk(decode(bytes));
    }

    private static String decode(byte[] b) {
        if (b.length > 1 && ((b[0] == (byte) 0xFF && b[1] == (byte) 0xFE) || (b[0] == (byte) 0xFE && b[1] == (byte) 0xFF)))
            return new String(b, StandardCharsets.UTF_16);
        try {
            return StandardCharsets.UTF_8.newDecoder().decode(ByteBuffer.wrap(b)).toString().replace("\uFEFF", "");
        } catch (CharacterCodingException e) {
            return new String(b, Charset.forName("windows-1252"));
        }
    }

    /**
     * Reads the words in a photo or scan with Tesseract, which runs on this computer.
     * The picture never leaves the server, so student data can be removed from the text before any AI call.
     */
    public List<String> readImage(byte[] bytes) {
        Path in = null, out = null;
        try {
            in = Files.createTempFile("ocr", ".img");
            out = Files.createTempFile("ocr", ".txt");
            Files.write(in, bytes);
            Process p = new ProcessBuilder(tesseract(), in.toString(), "stdout")
                .redirectOutput(out.toFile()).redirectError(ProcessBuilder.Redirect.DISCARD).start();
            if (!p.waitFor(60, TimeUnit.SECONDS)) {
                p.destroyForcibly();
                throw new IllegalArgumentException("Reading this picture took too long. Try a smaller or clearer one.");
            }
            if (p.exitValue() != 0) throw new IllegalArgumentException("This picture could not be read. Try a clearer JPG or PNG.");
            return chunk(Files.readString(out));
        } catch (IOException e) {
            throw new IllegalArgumentException("Pictures can't be read on this server yet (Tesseract is not installed). Upload a PDF, DOCX, DOC or TXT file instead.", e);
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            throw new IllegalArgumentException("Reading this picture was interrupted. Try again.", e);
        } finally {
            if (in != null) in.toFile().delete();
            if (out != null) out.toFile().delete();
        }
    }

    // The server may be started without Homebrew on its PATH, so look in the usual places first.
    private static String tesseract() {
        for (String path : new String[] {"/opt/homebrew/bin/tesseract", "/usr/local/bin/tesseract", "/usr/bin/tesseract"})
            if (Files.isExecutable(Path.of(path))) return path;
        return "tesseract";
    }

    static List<String> chunk(String text) {
        String t = text.replaceAll("[ \\t]+", " ").replaceAll("\\n{3,}", "\n\n").trim();
        List<String> pages = new ArrayList<>();
        int i = 0;
        while (i < t.length()) {
            int end = Math.min(t.length(), i + 3000);
            if (end < t.length()) { int br = t.lastIndexOf('\n', end); if (br > i + 1500) end = br; }
            pages.add(t.substring(i, end).trim());
            i = end;
        }
        if (pages.isEmpty()) pages.add("");
        return pages;
    }
}
