package edu.gannon.cis.studio.document;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class VirusScannerTest {
    @Test void readsCleanAndInfectedReplies() {
        assertEquals(VirusScanner.Status.CLEAN, VirusScanner.parse("stream: OK").status());
        var bad = VirusScanner.parse("stream: Eicar-Test-Signature FOUND");
        assertEquals(VirusScanner.Status.INFECTED, bad.status());
        assertEquals("Eicar-Test-Signature", bad.detail());
        assertEquals(VirusScanner.Status.UNAVAILABLE, VirusScanner.parse("INSTREAM size limit exceeded. ERROR").status());
    }

    @Test void reportsUnavailableWhenClamdIsNotRunning() {
        assertEquals(VirusScanner.Status.UNAVAILABLE, new VirusScanner("localhost", 1, true).scan(new byte[] {1}).status());
        assertEquals(VirusScanner.Status.UNAVAILABLE, new VirusScanner("localhost", 3310, false).scan(new byte[] {1}).status());
    }
}
