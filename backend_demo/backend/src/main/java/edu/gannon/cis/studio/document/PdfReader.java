package edu.gannon.cis.studio.document;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.apache.pdfbox.text.PDFTextStripper;
import org.springframework.stereotype.Component;

/** Pulls the text out of a PDF with Apache PDFBox, one string per page (pages are used for citations). */
@Component
public class PdfReader {

    public List<String> readPages(byte[] pdf) {
        try (PDDocument doc = Loader.loadPDF(pdf)) {
            PDFTextStripper stripper = new PDFTextStripper();
            List<String> pages = new ArrayList<>();
            for (int p = 1; p <= doc.getNumberOfPages(); p++) {
                stripper.setStartPage(p);
                stripper.setEndPage(p);
                pages.add(stripper.getText(doc).replaceAll("[ \\t]+", " ").trim());
            }
            return pages;
        } catch (IOException e) {
            throw new IllegalArgumentException("This file could not be read as a PDF.", e);
        }
    }
}
