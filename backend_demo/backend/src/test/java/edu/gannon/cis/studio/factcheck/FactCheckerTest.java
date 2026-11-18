package edu.gannon.cis.studio.factcheck;

import static org.junit.jupiter.api.Assertions.*;

import edu.gannon.cis.studio.factcheck.FactChecker.Article;
import edu.gannon.cis.studio.factcheck.FactChecker.Fact;
import edu.gannon.cis.studio.security.Redactor;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;

class FactCheckerTest {
    private final FactChecker checker = new FactChecker(new Redactor());
    private final List<Fact> facts = List.of(
        new Fact("Published", "March 2024", "p.1"),
        new Fact("Authors", "Dr. Jordan Ellis", "p.1"),
        new Fact("Sample", "340 participants", "p.2"));
    private final List<String> pages = List.of("The study of 340 participants was published in March 2024 by Dr. Jordan Ellis. Scores rose 12%.");

    private Article article(String body) {
        return new Article("Gannon study finds gains", "A short summary of the study.", body, "Read the paper.", "Students in a lab");
    }

    private String status(String sentence) {
        return (String) checker.check(article(sentence), facts, pages, "paper.pdf").sentences().get(0).get("status");
    }

    @Test void matchingNumberIsSupported() { assertEquals("supported", status("The study included 340 participants.")); }

    @Test void numberInThePdfIsSupported() { assertEquals("supported", status("Scores rose 12% after the program.")); }

    @Test void wrongYearIsContradictedAndOffersAFix() {
        var res = checker.check(article("The study was published in 2019."), facts, pages, "paper.pdf");
        var s = res.sentences().get(0);
        assertEquals("contradicted", s.get("status"));
        assertEquals("March 2024", ((Map<?, ?>) s.get("fix")).get("to"));
        assertTrue(res.blocked());
    }

    @Test void inventedNumberIsContradicted() { assertEquals("contradicted", status("The study included 999 participants.")); }

    @Test void unknownPersonIsOnlyUnclear() { assertEquals("unclear", status("The work was led by Dr. Pat Morgan.")); }

    @Test void generalSentenceIsUnclearAndShortFragmentIsNone() {
        assertEquals("unclear", status("This research matters for many people in the region."));
        assertEquals("none", status("Read on."));
    }

    @Test void missingAltTextBlocks() {
        var a = new Article("Headline", "Summary", "Gannon University researchers studied 340 participants.", "Go.", "");
        assertTrue(checker.check(a, facts, pages, "paper.pdf").blocked());
    }

    @Test void studentDataInArticleBlocks() {
        var res = checker.check(article("Gannon shared that Student ID: 12345678 took part."), facts, pages, "paper.pdf");
        assertTrue(res.blocked());
    }

    @Test void sentenceSplitterKeepsAbbreviationsAndLinksTogether() {
        var s = FactChecker.sentences("Dr. Ellis wrote it. See https://doi.org/10.1000/xyz for more. Done!");
        assertEquals(3, s.size());
        assertTrue(s.get(1).contains("https://doi.org/10.1000/xyz"));
    }
}
