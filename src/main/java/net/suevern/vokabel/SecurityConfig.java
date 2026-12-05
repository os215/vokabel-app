package net.suevern.vokabel;

import net.suevern.vokabel.repository.SchoolClassRepository;
import net.suevern.vokabel.school.LoginSelectionFilter;
import net.suevern.vokabel.security.CustomUserDetailsService;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.security.config.annotation.method.configuration.EnableMethodSecurity;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.oauth2.client.web.OAuth2AuthorizationRequestRedirectFilter;
import org.springframework.security.web.SecurityFilterChain;

@Configuration
@EnableMethodSecurity
public class SecurityConfig {

    private final CustomUserDetailsService userDetailsService;
    private final SchoolClassRepository schoolClassRepository;

    public SecurityConfig(CustomUserDetailsService userDetailsService, SchoolClassRepository schoolClassRepository) {
        this.userDetailsService = userDetailsService;
        this.schoolClassRepository = schoolClassRepository;
    }

    @Bean
    public PasswordEncoder passwordEncoder() {
        return new BCryptPasswordEncoder();
    }

    @Bean
    public SecurityFilterChain securityFilterChain(HttpSecurity http) {
        http
                .authorizeHttpRequests(auth -> auth
                        .requestMatchers(
                                "/manifest.json",
                                "/icon-120.png",
                                "/icon-180.png",
                                "/icon-192.png",
                                "/icon-512.png",
                                "/icon-1024.png",
                                "/favicon.ico",
                                "/oauth2/**",
                                "/login/**",
                                "/error",
                                "/styles.css",
                                "/actuator/health/**"
                        ).permitAll()
                        .anyRequest().authenticated()
                )
                .csrf(csrf -> csrf
                        .ignoringRequestMatchers("/api/**")
                )
                .formLogin(form -> form
                        .loginPage("/login")
                        .defaultSuccessUrl("/", true)
                        .permitAll()
                )
                .oauth2Login(oauth2 -> oauth2
                        .loginPage("/login")
                        .defaultSuccessUrl("/", true)
                )
                .logout(logout -> logout.logoutSuccessUrl("/"))
                // Class + subject are required at sign-in (#50); runs before the password and Azure login filters
                .addFilterBefore(new LoginSelectionFilter(schoolClassRepository), OAuth2AuthorizationRequestRedirectFilter.class)
                .userDetailsService(userDetailsService);
        return http.build();
    }
}
