package net.suevern.vokabel.security;

import net.suevern.vokabel.entity.ListComment;
import net.suevern.vokabel.entity.VocabList;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class ListAccessTest {

    private static ListAccess as(String email, String role) {
        var auth = new UsernamePasswordAuthenticationToken(email, "x", List.of(new SimpleGrantedAuthority(role)));
        return ListAccess.of(auth, email);
    }

    private final ListAccess admin = as("admin@example.com", "ROLE_POWERUSER");
    private final ListAccess anna = as("anna@example.com", "ROLE_MEMBER");
    private final ListAccess ben = as("ben@example.com", "ROLE_MEMBER");
    private final ListAccess visitor = as("visitor@example.com", "ROLE_VISITOR");

    private static VocabList list(String owner, boolean published) {
        VocabList list = new VocabList("Liste", owner);
        list.setPublished(published);
        return list;
    }

    @Test
    void legacyListsWithoutFlagArePublished() {
        assertTrue(new VocabList("Alt", "admin@example.com").isPublished());
    }

    @Test
    void memberSeesOwnAndPublishedListsButEditsOnlyOwn() {
        VocabList annaPrivate = list("anna@example.com", false);
        VocabList benPublished = list("ben@example.com", true);
        VocabList benPrivate = list("ben@example.com", false);

        assertTrue(anna.canView(annaPrivate));
        assertTrue(anna.canEdit(annaPrivate));
        assertTrue(anna.canView(benPublished));
        assertFalse(anna.canEdit(benPublished));
        assertFalse(anna.canView(benPrivate));
        assertTrue(anna.canCreateLists());
    }

    @Test
    void visitorOnlyReadsPublishedLists() {
        assertTrue(visitor.canView(list("ben@example.com", true)));
        assertFalse(visitor.canView(list("ben@example.com", false)));
        assertFalse(visitor.canEdit(list("visitor@example.com", true)));
        assertFalse(visitor.canComment(list("ben@example.com", true)));
        assertFalse(visitor.canCreateLists());
    }

    @Test
    void adminSeesAndEditsEverything() {
        VocabList benPrivate = list("ben@example.com", false);
        assertTrue(admin.canView(benPrivate));
        assertTrue(admin.canEdit(benPrivate));
        assertTrue(admin.canSeeAllComments(benPrivate));
    }

    @Test
    void notesAreVisibleToAuthorOwnerAndAdminsOnly() {
        VocabList benPublished = list("ben@example.com", true);
        ListComment note = new ListComment(benPublished, "anna@example.com", "Tippfehler");
        ListAccess carl = as("carl@example.com", "ROLE_MEMBER");

        assertTrue(anna.canComment(benPublished));
        assertTrue(anna.canSeeComment(note));
        assertTrue(anna.isAuthor(note));
        assertFalse(anna.canManageComment(note));

        assertTrue(ben.canSeeComment(note));
        assertTrue(ben.canManageComment(note));

        assertTrue(admin.canSeeComment(note));
        assertTrue(admin.canManageComment(note));

        assertFalse(carl.canSeeComment(note));
        assertFalse(visitor.canSeeComment(note));
    }
}
