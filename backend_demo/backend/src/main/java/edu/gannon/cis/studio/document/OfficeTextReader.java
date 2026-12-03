package edu.gannon.cis.studio.document;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import org.apache.poi.openxml4j.util.ZipSecureFile;
import org.apache.poi.xslf.usermodel.XMLSlideShow;
import org.apache.poi.xslf.usermodel.XSLFShape;
import org.apache.poi.xslf.usermodel.XSLFSlide;
import org.apache.poi.xslf.usermodel.XSLFTextShape;
import org.apache.poi.xwpf.usermodel.XWPFDocument;
import org.apache.poi.xwpf.usermodel.XWPFParagraph;
import org.springframework.stereotype.Component;

/**
 * Reads text from DOCX and PPTX with Apache POI, and from TXT directly.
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
            StringBuilder sb = new StringBuilder();
            for (XWPFParagraph p : doc.getParagraphs()) sb.append(p.getText()).append('\n');
            return chunk(sb.toString());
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

    public List<String> readTxt(byte[] bytes) {
        return chunk(new String(bytes, StandardCharsets.UTF_8));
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
