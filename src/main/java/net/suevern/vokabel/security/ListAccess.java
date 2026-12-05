package net.suevern.vokabel.security;

import net.suevern.vokabel.entity.ListComment;
import net.suevern.vokabel.entity.VocabList;
import net.suevern.vokabel.school.LoginSelection;
import org.springframework.security.core.Authentication;

import java.util.Objects;

/**
 * Access rules for vocabulary lists and their notes ("Anmerkungen").
 * <ul>
 *   <li>POWERUSER (admin): sees and edits every list, sees every note.</li>
 *   <li>MEMBER (Mitnutzer): owns and edits their own lists, sees published lists of others (read-only)
 *       and can send notes about them.</li>
 *   <li>VISITOR: sees published lists only.</li>
 * </ul>
 * Everybody but admins only sees lists of the class and subject chosen at sign-in ({@link LoginSelection});
 * lists without a class or subject (created before #50) are shown for every class or subject.
 */
public record ListAccess(String email, boolean admin, boolean member, LoginSelection selection) {

    public static final String ROLE_POWERUSER = "ROLE_POWERUSER";
    public static final String ROLE_MEMBER = "ROLE_MEMBER";

    public static ListAccess of(Authentication authentication, String email) {
        return of(authentication, email, LoginSelection.NONE);
    }

    public static ListAccess of(Authentication authentication, String email, LoginSelection selection) {
        boolean admin = hasAuthority(authentication, ROLE_POWERUSER);
        boolean member = hasAuthority(authentication, ROLE_MEMBER);
        return new ListAccess(email, admin, member, selection == null ? LoginSelection.NONE : selection);
    }

    private static boolean hasAuthority(Authentication authentication, String authority) {
        return authentication != null && authentication.getAuthorities().stream()
                .anyMatch(a -> authority.equals(a.getAuthority()));
    }

    public boolean isOwner(VocabList list) {
        return email != null && email.equals(list.getOwnerEmail());
    }

    /** May create lists of their own. */
    public boolean canCreateLists() {
        return admin || member;
    }

    /** List belongs to the class and subject chosen at sign-in (or has none set). */
    public boolean matchesSelection(VocabList list) {
        return matches(list.getSchoolClass(), selection.schoolClass()) && matches(list.getSubject(), selection.subject());
    }

    private static boolean matches(String listValue, String selected) {
        return listValue == null || Objects.equals(listValue, selected);
    }

    public boolean canView(VocabList list) {
        return admin || (matchesSelection(list) && (list.isPublished() || isOwner(list)));
    }

    public boolean canEdit(VocabList list) {
        return admin || (member && isOwner(list) && matchesSelection(list));
    }

    /** May send notes about a list they can see. */
    public boolean canComment(VocabList list) {
        return (admin || member) && canView(list);
    }

    /** Sees all notes of the list (owner and admins); everybody else only sees their own notes. */
    public boolean canSeeAllComments(VocabList list) {
        return admin || isOwner(list);
    }

    public boolean canSeeComment(ListComment comment) {
        return canSeeAllComments(comment.getVocabList()) || isAuthor(comment);
    }

    /** Owner and admins handle notes (mark as done / delete). */
    public boolean canManageComment(ListComment comment) {
        return canSeeAllComments(comment.getVocabList());
    }

    public boolean isAuthor(ListComment comment) {
        return email != null && email.equals(comment.getAuthorEmail());
    }
}
