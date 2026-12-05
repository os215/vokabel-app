package net.suevern.vokabel.school;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import net.suevern.vokabel.repository.SchoolClassRepository;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;

/**
 * Makes class and subject mandatory at sign-in.
 * <ul>
 *   <li>The password login ({@code POST /login}) and the start of the Azure login ({@code /oauth2/authorization/*})
 *       must carry a valid {@code schoolClass} and {@code subject}; they are stored in the session (Spring Security keeps
 *       session attributes when it changes the session id after login). Otherwise the user is sent back to the login page.</li>
 *   <li>A signed-in user without a selection (e.g. a session from before this feature) who opens the app is sent to
 *       {@code /auswahl} to choose.</li>
 * </ul>
 * Registered in {@code SecurityConfig} in front of the login filters; not a Spring bean on purpose.
 */
public class LoginSelectionFilter extends OncePerRequestFilter {

    private final SchoolClassRepository schoolClassRepository;

    public LoginSelectionFilter(SchoolClassRepository schoolClassRepository) {
        this.schoolClassRepository = schoolClassRepository;
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        String path = request.getRequestURI().substring(request.getContextPath().length());
        boolean passwordLogin = "POST".equals(request.getMethod()) && "/login".equals(path);
        boolean azureLogin = path.startsWith("/oauth2/authorization/");

        if (passwordLogin || azureLogin) {
            LoginSelection selection = new LoginSelection(
                    trimToNull(request.getParameter(LoginSelection.PARAM_CLASS)),
                    trimToNull(request.getParameter(LoginSelection.PARAM_SUBJECT)));
            if (!isValid(selection)) {
                response.sendRedirect(request.getContextPath() + "/login?auswahl");
                return;
            }
            selection.storeIn(request.getSession(true));
        } else if (isAppPage(path) && isSignedIn() && !LoginSelection.from(request).isComplete()) {
            response.sendRedirect(request.getContextPath() + "/auswahl");
            return;
        }
        chain.doFilter(request, response);
    }

    public boolean isValid(LoginSelection selection) {
        return selection.isComplete()
                && LoginSelection.isSubject(selection.subject())
                && schoolClassRepository.existsByName(selection.schoolClass());
    }

    private static boolean isAppPage(String path) {
        return "/".equals(path) || "/index.html".equals(path);
    }

    private static boolean isSignedIn() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.isAuthenticated() && !(auth instanceof AnonymousAuthenticationToken);
    }

    static String trimToNull(String value) {
        if (value == null) return null;
        String t = value.strip();
        return t.isEmpty() ? null : t;
    }
}
