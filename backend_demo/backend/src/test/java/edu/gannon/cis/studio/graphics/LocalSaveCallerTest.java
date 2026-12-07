package edu.gannon.cis.studio.graphics;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

import org.junit.jupiter.api.Test;

class LocalSaveCallerTest {
    @Test
    void onlyThisComputerMaySaveToDownloads() throws Exception {
        assertTrue(LocalSaveController.isThisComputer("127.0.0.1", null));
        assertTrue(LocalSaveController.isThisComputer("127.0.0.1", "::1"));
        assertFalse(LocalSaveController.isThisComputer("192.168.1.20", null));
        assertFalse(LocalSaveController.isThisComputer("127.0.0.1", "192.168.1.20"));
        assertFalse(LocalSaveController.isThisComputer("127.0.0.1", "127.0.0.1, 192.168.1.20"));
    }
}
