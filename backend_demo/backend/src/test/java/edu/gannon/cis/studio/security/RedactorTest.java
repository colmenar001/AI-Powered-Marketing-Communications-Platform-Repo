package edu.gannon.cis.studio.security;

import static org.junit.jupiter.api.Assertions.*;

import org.junit.jupiter.api.Test;

class RedactorTest {
    private final Redactor r = new Redactor();

    @Test void removesStudentIdGpaAndGrade() {
        var res = r.scrub("Student ID: 12345678 earned a GPA of 3.85 and final grade: A-. Also G12345678.");
        assertFalse(res.text().contains("12345678"));
        assertFalse(res.text().contains("3.85"));
        assertTrue(res.text().contains("[GPA removed]"));
        assertTrue(res.text().contains("[grade removed]"));
        assertTrue(res.removed() >= 4);
    }

    @Test void removesEmailSsnPhoneAndDob() {
        var res = r.scrub("Contact jane.doe@gannon.edu, SSN 123-45-6789, call (814) 871-7000. DOB: 04/12/2002.");
        assertFalse(res.text().contains("@gannon.edu"));
        assertFalse(res.text().contains("123-45-6789"));
        assertFalse(res.text().contains("871-7000"));
        assertFalse(res.text().contains("04/12/2002"));
    }

    @Test void leavesOrdinaryTextAlone() {
        String t = "Gannon researchers measured a 12% rise in 2024 across 340 participants.";
        var res = r.scrub(t);
        assertEquals(t, res.text());
        assertEquals(0, res.removed());
    }

    @Test void hasStudentDataIgnoresEmailAndPhoneButCatchesIds() {
        assertFalse(r.hasStudentData("Write to news@gannon.edu or call 814-871-7000."));
        assertTrue(r.hasStudentData("Student ID 12345678 was involved."));
        assertTrue(r.hasStudentData("SSN 123-45-6789"));
        assertFalse(r.hasStudentData(null));
    }
}
