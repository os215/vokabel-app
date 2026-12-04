package net.suevern.vokabel.security;

import net.suevern.vokabel.entity.User;
import net.suevern.vokabel.repository.UserRepository;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;

import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CustomUserDetailsServiceTest {

    private final UserRepository userRepository = mock(UserRepository.class);
    private final CustomUserDetailsService service = new CustomUserDetailsService(userRepository);
    private final BCryptPasswordEncoder encoder = new BCryptPasswordEncoder();

    @Test
    void bootstrapUserIsAvailableWhenNoUsersExist() {
        when(userRepository.count()).thenReturn(0L);

        UserDetails details = service.loadUserByUsername("Moin");

        assertEquals("Moin", details.getUsername());
        assertTrue(encoder.matches("Scheiße", details.getPassword()));
        assertFalse(encoder.matches("Scheisse", details.getPassword()));
        assertTrue(details.isEnabled());
        assertTrue(details.getAuthorities().stream()
                .anyMatch(a -> "ROLE_POWERUSER".equals(a.getAuthority())));
    }

    @Test
    void bootstrapUserIsRejectedOnceUsersExist() {
        when(userRepository.count()).thenReturn(1L);
        when(userRepository.findByEmail("Moin")).thenReturn(Optional.empty());

        assertThrows(UsernameNotFoundException.class, () -> service.loadUserByUsername("Moin"));
    }

    @Test
    void bootstrapUsernameIsCaseSensitive() {
        when(userRepository.count()).thenReturn(0L);
        when(userRepository.findByEmail("moin")).thenReturn(Optional.empty());

        assertThrows(UsernameNotFoundException.class, () -> service.loadUserByUsername("moin"));
    }

    @Test
    void regularUsersAreAlwaysVisitors() {
        User user = new User("anna@example.com", encoder.encode("secret"), "Anna");
        user.setRoles(Set.of("VISITOR", "POWERUSER"));
        when(userRepository.findByEmail("anna@example.com")).thenReturn(Optional.of(user));

        UserDetails details = service.loadUserByUsername("anna@example.com");

        assertEquals(Set.of("ROLE_VISITOR"), details.getAuthorities().stream()
                .map(a -> a.getAuthority()).collect(java.util.stream.Collectors.toSet()));
    }

    @Test
    void membersGetMemberRole() {
        User user = new User("ben@example.com", encoder.encode("secret"), "Ben");
        user.setRoles(Set.of("MEMBER"));
        when(userRepository.findByEmail("ben@example.com")).thenReturn(Optional.of(user));

        UserDetails details = service.loadUserByUsername("ben@example.com");

        assertEquals(Set.of("ROLE_MEMBER"), details.getAuthorities().stream()
                .map(a -> a.getAuthority()).collect(java.util.stream.Collectors.toSet()));
    }

    @Test
    void createUserOnlyAllowsInternalRoles() {
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        assertEquals(Set.of("MEMBER"), service.createUser("a@example.com", "x", "A", "member").getRoles());
        assertEquals(Set.of("VISITOR"), service.createUser("b@example.com", "x", "B", "POWERUSER").getRoles());
        assertEquals(Set.of("VISITOR"), service.createUser("c@example.com", "x", "C", null).getRoles());
    }
}
