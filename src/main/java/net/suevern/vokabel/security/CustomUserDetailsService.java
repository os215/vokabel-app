package net.suevern.vokabel.security;

import net.suevern.vokabel.entity.User;
import net.suevern.vokabel.repository.UserRepository;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.userdetails.UserDetails;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.security.core.userdetails.UsernameNotFoundException;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.stereotype.Service;

import java.util.HashSet;
import java.util.Set;

@Service
public class CustomUserDetailsService implements UserDetailsService {

    /**
     * Bootstrap account that only works while there is no user in the database.
     * It has the POWERUSER role so the first real users can be created via /users.
     */
    public static final String BOOTSTRAP_USERNAME = "Moin";

    public static final String ROLE_VISITOR = "VISITOR";
    /** Mitnutzer: own lists, read-only access to published lists of others, can send notes. */
    public static final String ROLE_MEMBER = "MEMBER";
    /** Roles an internal (email/password) user may have. POWERUSER only comes from Azure. */
    public static final Set<String> INTERNAL_ROLES = Set.of(ROLE_VISITOR, ROLE_MEMBER);
    private static final String BOOTSTRAP_PASSWORD_HASH = new BCryptPasswordEncoder().encode("Scheiße");

    private final UserRepository userRepository;

    public CustomUserDetailsService(UserRepository userRepository) {
        this.userRepository = userRepository;
    }

    @Override
    public UserDetails loadUserByUsername(String email) throws UsernameNotFoundException {
        if (BOOTSTRAP_USERNAME.equals(email) && userRepository.count() == 0) {
            return org.springframework.security.core.userdetails.User.builder()
                    .username(BOOTSTRAP_USERNAME)
                    .password(BOOTSTRAP_PASSWORD_HASH)
                    .authorities(new SimpleGrantedAuthority("ROLE_POWERUSER"))
                    .build();
        }

        User user = userRepository.findByEmail(email)
                .orElseThrow(() -> new UsernameNotFoundException("User not found with email: " + email));

        // Internal repository users are VISITOR or MEMBER (Mitnutzer), never POWERUSER
        String role = user.getRoles().contains(ROLE_MEMBER) ? ROLE_MEMBER : ROLE_VISITOR;
        Set<GrantedAuthority> authorities = Set.of(new SimpleGrantedAuthority("ROLE_" + role));

        return org.springframework.security.core.userdetails.User.builder()
                .username(user.getEmail())
                .password(user.getPassword())
                .authorities(authorities)
                .disabled(!user.isEnabled())
                .build();
    }

    /**
     * Creates a new internal user with the VISITOR role.
     */
    public User createUser(String email, String encodedPassword, String name) {
        return createUser(email, encodedPassword, name, ROLE_VISITOR);
    }

    /**
     * Creates a new internal user. Internal users can only be VISITOR or MEMBER;
     * any other role is replaced with VISITOR.
     */
    public User createUser(String email, String encodedPassword, String name, String role) {
        User user = new User(email, encodedPassword, name);
        user.setRoles(new HashSet<>(Set.of(normalizeRole(role))));
        return userRepository.save(user);
    }

    /** Maps a requested role to an allowed internal role (defaults to VISITOR). */
    public static String normalizeRole(String role) {
        if (role != null && INTERNAL_ROLES.contains(role.trim().toUpperCase(java.util.Locale.ROOT))) {
            return role.trim().toUpperCase(java.util.Locale.ROOT);
        }
        return ROLE_VISITOR;
    }

    public boolean userExists(String email) {
        return userRepository.existsByEmail(email);
    }
}

