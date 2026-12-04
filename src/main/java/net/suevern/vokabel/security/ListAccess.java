package net.suevern.vokabel.security;

import net.suevern.vokabel.entity.ListComment;
import net.suevern.vokabel.entity.VocabList;
import org.springframework.security.core.Authentication;

/**
 * Access rules for vocabulary lists and their notes ("Anmerkungen").
 * <ul>
 *   <li>POWERUSER (admin): sees and edits every list, sees every note.</li>
 *   <li>MEMBER (Mitnutzer): owns and edits their own lists, sees published lists of others (read-only)
 *       and can send notes about them.</li>
 *   <li>VISITOR: sees published lists only.</li>
 * </ul>
 */
public record ListAccess(String email, boolean admin, boolean member) {

    public static final String ROLE_POWERUSER = "ROLE_POWERUSER";
    public static final String ROLE_MEMBER = "ROLE_MEMBER";

    public static ListAccess of(Authentication authentication, String email) {
        boolean admin = hasAuthority(authentication, ROLE_POWERUSER);
        boolean member = hasAuthority(authentication, ROLE_MEMBER);
        return new ListAccess(email, admin, member);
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

    public boolean canView(VocabList list) {
        return admin || list.isPublished() || isOwner(list);
    }

    public boolean canEdit(VocabList list) {
        return admin || (member && isOwner(list));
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
