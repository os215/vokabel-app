package net.suevern.vokabel.school;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import org.springframework.web.context.request.RequestContextHolder;
import org.springframework.web.context.request.ServletRequestAttributes;

import java.util.List;

/**
 * Class ("Klasse") and subject ("Fach") a user picks on the login page. Kept in the HTTP session,
 * so it can differ from login to login. Lists are filtered by it (see {@code ListAccess}).
 */
public record LoginSelection(String schoolClass, String subject) {

    public static final List<String> SUBJECTS = List.of("Englisch", "Französisch");

    public static final String PARAM_CLASS = "schoolClass";
    public static final String PARAM_SUBJECT = "subject";

    static final String SESSION_CLASS = LoginSelection.class.getName() + ".schoolClass";
    static final String SESSION_SUBJECT = LoginSelection.class.getName() + ".subject";

    public static final LoginSelection NONE = new LoginSelection(null, null);

    public static boolean isSubject(String subject) {
        return subject != null && SUBJECTS.contains(subject);
    }

    public boolean isComplete() {
        return schoolClass != null && subject != null;
    }

    public static LoginSelection from(HttpSession session) {
        if (session == null) {
            return NONE;
        }
        return new LoginSelection((String) session.getAttribute(SESSION_CLASS), (String) session.getAttribute(SESSION_SUBJECT));
    }

    public static LoginSelection from(HttpServletRequest request) {
        return request == null ? NONE : from(request.getSession(false));
    }

    /** The selection of the current web request (NONE outside a request). */
    public static LoginSelection current() {
        if (RequestContextHolder.getRequestAttributes() instanceof ServletRequestAttributes attrs) {
            return from(attrs.getRequest());
        }
        return NONE;
    }

    public void storeIn(HttpSession session) {
        session.setAttribute(SESSION_CLASS, schoolClass);
        session.setAttribute(SESSION_SUBJECT, subject);
    }
}
