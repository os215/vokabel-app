package net.suevern.vokabel.school;

import net.suevern.vokabel.repository.SchoolClassRepository;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class LoginSelectionFilterTest {

    private final SchoolClassRepository repository = mock(SchoolClassRepository.class);
    private final LoginSelectionFilter filter = new LoginSelectionFilter(repository);

    {
        when(repository.existsByName("7Gb 26/27")).thenReturn(true);
    }

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    private static MockHttpServletRequest passwordLogin(String schoolClass, String subject) {
        MockHttpServletRequest request = new MockHttpServletRequest("POST", "/login");
        if (schoolClass != null) request.setParameter("schoolClass", schoolClass);
        if (subject != null) request.setParameter("subject", subject);
        return request;
    }

    @Test
    void validChoiceIsStoredInTheSessionAndLoginContinues() throws Exception {
        MockHttpServletRequest request = passwordLogin("7Gb 26/27", "Englisch");
        MockFilterChain chain = new MockFilterChain();

        filter.doFilter(request, new MockHttpServletResponse(), chain);

        assertNotNull(chain.getRequest(), "login must continue");
        assertEquals(new LoginSelection("7Gb 26/27", "Englisch"), LoginSelection.from(request.getSession(false)));
    }

    @Test
    void loginWithoutClassOrSubjectGoesBackToTheLoginPage() throws Exception {
        for (MockHttpServletRequest request : List.of(
                passwordLogin(null, "Englisch"),
                passwordLogin("7Gb 26/27", null),
                passwordLogin("7Gb 26/27", "Latein"),
                passwordLogin("unbekannt", "Englisch"))) {
            MockHttpServletResponse response = new MockHttpServletResponse();
            MockFilterChain chain = new MockFilterChain();

            filter.doFilter(request, response, chain);

            assertNull(chain.getRequest(), "login must not continue");
            assertEquals("/login?auswahl", response.getRedirectedUrl());
        }
    }

    @Test
    void azureLoginAlsoNeedsAChoice() throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", "/oauth2/authorization/azure");
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(request, response, new MockFilterChain());
        assertEquals("/login?auswahl", response.getRedirectedUrl());

        request = new MockHttpServletRequest("GET", "/oauth2/authorization/azure");
        request.setParameter("schoolClass", "7Gb 26/27");
        request.setParameter("subject", "Französisch");
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(request, new MockHttpServletResponse(), chain);
        assertNotNull(chain.getRequest());
        assertEquals("Französisch", LoginSelection.from(request.getSession(false)).subject());
    }

    @Test
    void signedInUserWithoutChoiceIsAskedToChoose() throws Exception {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "anna@example.com", "x", List.of(new SimpleGrantedAuthority("ROLE_MEMBER"))));
        MockHttpServletResponse response = new MockHttpServletResponse();

        filter.doFilter(new MockHttpServletRequest("GET", "/"), response, new MockFilterChain());
        assertEquals("/auswahl", response.getRedirectedUrl());

        MockHttpServletRequest withChoice = new MockHttpServletRequest("GET", "/");
        new LoginSelection("7Gb 26/27", "Englisch").storeIn(withChoice.getSession());
        MockFilterChain chain = new MockFilterChain();
        filter.doFilter(withChoice, new MockHttpServletResponse(), chain);
        assertNotNull(chain.getRequest());
    }
}
