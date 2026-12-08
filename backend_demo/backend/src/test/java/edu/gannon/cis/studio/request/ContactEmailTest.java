package edu.gannon.cis.studio.request;

import static org.junit.jupiter.api.Assertions.*;

import edu.gannon.cis.studio.security.Redactor;
import org.junit.jupiter.api.Test;

class ContactEmailTest {
    @Test void findsTheAddressReadersAreAskedToWriteTo() {
        assertEquals("lab@gannon.edu", Redactor.contactEmail("Email a resume and a short paragraph to\nlab@gannon.edu by January 15."));
    }

    @Test void ignoresStudentAndUnrelatedAddresses() {
        assertNull(Redactor.contactEmail("Contact: sam@students.gannon.edu"));
        assertNull(Redactor.contactEmail("Roster: pat@gannon.edu"));
    }

    @Test void putsTheAddressBackWhereThePlaceholderIs() {
        var a = RequestService.withContact(new RequestService.ArticleIn("H", "S", "Write to {{CONTACT_EMAIL}}.", "#CIS", "alt"), "lab@gannon.edu");
        assertEquals("Write to lab@gannon.edu.", a.body());
    }

    @Test void addsAContactLineWhenTheAiLeftItOut() {
        var a = RequestService.withContact(new RequestService.ArticleIn("H", "S", "Join the lab.", "#CIS", "alt"), "lab@gannon.edu");
        assertTrue(a.body().endsWith("Contact: lab@gannon.edu"));
    }
}
