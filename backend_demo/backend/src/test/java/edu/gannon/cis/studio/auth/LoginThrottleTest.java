package edu.gannon.cis.studio.auth;

import static org.junit.jupiter.api.Assertions.*;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import org.junit.jupiter.api.Test;

class LoginThrottleTest {
    static class MutableClock extends Clock {
        Instant now = Instant.parse("2026-01-01T00:00:00Z");
        @Override public ZoneOffset getZone() { return ZoneOffset.UTC; }
        @Override public Clock withZone(java.time.ZoneId z) { return this; }
        @Override public Instant instant() { return now; }
    }

    @Test void locksAfterFiveFailuresAndUnlocksAfterTheLockPasses() {
        var clock = new MutableClock();
        var t = new LoginThrottle(clock);
        for (int i = 0; i < 4; i++) t.failed("a@gannon.edu");
        assertEquals(0, t.secondsLocked("a@gannon.edu"));
        t.failed("a@gannon.edu");
        assertTrue(t.secondsLocked("a@gannon.edu") > 0);
        assertEquals(0, t.secondsLocked("b@gannon.edu"), "other accounts are unaffected");
        clock.now = clock.now.plus(LoginThrottle.LOCK).plusSeconds(2);
        assertEquals(0, t.secondsLocked("a@gannon.edu"));
    }

    @Test void oldFailuresFallOutOfTheWindow() {
        var clock = new MutableClock();
        var t = new LoginThrottle(clock);
        for (int i = 0; i < 4; i++) t.failed("a@gannon.edu");
        clock.now = clock.now.plus(Duration.ofMinutes(20));
        t.failed("a@gannon.edu");
        assertEquals(0, t.secondsLocked("a@gannon.edu"));
    }

    @Test void successClearsTheCount() {
        var t = new LoginThrottle(new MutableClock());
        for (int i = 0; i < 4; i++) t.failed("a@gannon.edu");
        t.succeeded("a@gannon.edu");
        t.failed("a@gannon.edu");
        assertEquals(0, t.secondsLocked("a@gannon.edu"));
    }
}
