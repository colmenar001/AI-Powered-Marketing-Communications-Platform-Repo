package edu.gannon.cis.studio.document;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;
import org.springframework.stereotype.Component;

/**
 * Reads text from DOCX, PPTX and TXT without extra libraries (DOCX and PPTX are zip files of XML).
 * Returns "pages" like PdfReader does: one per slide for PPTX, one per ~3000 characters otherwise.
 * Entries are read with a size cap so a zip bomb cannot exhaust memory.
 */
@Component
public class OfficeTextReader {
    private static final int MAX_ENTRY_BYTES = 30 * 1024 * 1024;
    private static final Pattern SLIDE = Pattern.compile("ppt/slides/slide(\\d+)\\.xml");

    public List<String> readDocx(byte[] bytes) {
        String xml = entries(bytes, "word/document.xml").stream().findFirst()
            .orElseThrow(() -> new IllegalArgumentException("This file could not be read as a DOCX."));
        xml = xml.replaceAll("</w:p>", "\n").replaceAll("<w:tab/>", " ").replaceAll("<w:br/>", "\n");
        return chunk(unescape(xml.replaceAll("<[^>]+>", "")));
    }

    public List<String> readPptx(byte[] bytes) {
        List<String> slides = new ArrayList<>();
        var found = new java.util.TreeMap<Integer, String>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry e;
            while ((e = zip.getNextEntry()) != null) {
                var m = SLIDE.matcher(e.getName());
                if (m.matches()) found.put(Integer.parseInt(m.group(1)), readCapped(zip));
            }
        } catch (IOException ex) {
            throw new IllegalArgumentException("This file could not be read as a PPTX.", ex);
        }
        if (found.isEmpty()) throw new IllegalArgumentException("This file could not be read as a PPTX.");
        for (String xml : found.values()) {
            String t = xml.replaceAll("</a:p>", "\n").replaceAll("<[^>]+>", "");
            slides.add(unescape(t).replaceAll("[ \\t]+", " ").trim());
        }
        return slides;
    }

    public List<String> readTxt(byte[] bytes) {
        return chunk(new String(bytes, StandardCharsets.UTF_8));
    }

    private List<String> entries(byte[] bytes, String name) {
        List<String> out = new ArrayList<>();
        try (ZipInputStream zip = new ZipInputStream(new ByteArrayInputStream(bytes))) {
            ZipEntry e;
            while ((e = zip.getNextEntry()) != null) if (e.getName().equals(name)) out.add(readCapped(zip));
        } catch (IOException ex) {
            throw new IllegalArgumentException("This file could not be read.", ex);
        }
        return out;
    }

    private static String readCapped(ZipInputStream zip) throws IOException {
        byte[] buf = zip.readNBytes(MAX_ENTRY_BYTES + 1);
        if (buf.length > MAX_ENTRY_BYTES) throw new IllegalArgumentException("This file is too large once unpacked.");
        return new String(buf, StandardCharsets.UTF_8);
    }

    private static String unescape(String s) {
        return s.replace("&lt;", "<").replace("&gt;", ">").replace("&quot;", "\"").replace("&apos;", "'").replace("&amp;", "&");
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
