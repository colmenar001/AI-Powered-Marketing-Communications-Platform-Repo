package edu.gannon.cis.studio.config;

import edu.gannon.cis.studio.auth.TokenFilter;
import java.util.List;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.security.config.Customizer;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.crypto.argon2.Argon2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.security.web.SecurityFilterChain;
import org.springframework.security.web.authentication.UsernamePasswordAuthenticationFilter;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.CorsConfigurationSource;
import org.springframework.web.cors.UrlBasedCorsConfigurationSource;

/**
 * Every request is checked here before it reaches any controller.
 * Public: sign-in, the CIS News read-only API, health, Swagger. Everything else needs a token.
 * Approve and send-back need the APPROVER role, so a faculty account gets 403.
 * Departments, templates and knowledge base changes need the ADMIN role.
 */
@Configuration
public class SecurityConfig {

    @Bean
    SecurityFilterChain filterChain(HttpSecurity http, TokenFilter tokenFilter) throws Exception {
        http.csrf(c -> c.disable())
            // Extra browser protections on every API answer: never framed, never leak the page address, no camera/mic/location.
            .headers(h -> h
                .frameOptions(f -> f.deny())
                .referrerPolicy(r -> r.policy(org.springframework.security.web.header.writers.ReferrerPolicyHeaderWriter.ReferrerPolicy.NO_REFERRER))
                .addHeaderWriter(new org.springframework.security.web.header.writers.StaticHeadersWriter("Permissions-Policy", "camera=(), microphone=(), geolocation=()")))
            .cors(Customizer.withDefaults())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/api/auth/**", "/api/public/**", "/actuator/health/**",
                        "/swagger-ui/**", "/swagger-ui.html", "/v3/api-docs/**").permitAll()
                .requestMatchers(HttpMethod.POST, "/api/requests/*/approve", "/api/requests/*/send-back").hasRole("APPROVER")
                // Departments, graphic templates and the knowledge base can only be changed by an Admin.
                .requestMatchers(HttpMethod.POST, "/api/departments", "/api/templates", "/api/kb", "/api/academic-calendar", "/api/clubs").hasRole("ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/templates/*", "/api/kb/*", "/api/academic-calendar/*", "/api/clubs/*").hasRole("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/templates/*", "/api/kb/*", "/api/academic-calendar/*", "/api/clubs/*").hasRole("ADMIN")
                // Template system (FR-3): layouts, where they apply, and the brand kit are Admin-only to change.
                .requestMatchers(HttpMethod.POST, "/api/layouts", "/api/brand-kit/logo").hasRole("ADMIN")
                .requestMatchers(HttpMethod.PUT, "/api/layouts/*", "/api/layouts/*/assignments", "/api/brand-kit").hasRole("ADMIN")
                .requestMatchers(HttpMethod.DELETE, "/api/layouts/*").hasRole("ADMIN")
                // Report numbers: Approvers (their department) and Admins (everything). Faculty get 403.
                .requestMatchers(HttpMethod.GET, "/api/reports/**").hasAnyRole("APPROVER", "ADMIN")
                .anyRequest().authenticated())
            .exceptionHandling(e -> e
                .authenticationEntryPoint((req, res, ex) -> {
                    res.setStatus(401);
                    res.setContentType("application/json");
                    res.getWriter().write("{\"message\":\"Sign in first.\"}");
                })
                .accessDeniedHandler((req, res, ex) -> {
                    res.setStatus(403);
                    res.setContentType("application/json");
                    res.getWriter().write("{\"message\":\"Your role is not allowed to do this. (403 Forbidden)\"}");
                }))
            .addFilterBefore(tokenFilter, UsernamePasswordAuthenticationFilter.class);
        return http.build();
    }

    /** Passwords are stored as Argon2id hashes. */
    @Bean
    PasswordEncoder passwordEncoder() {
        return Argon2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    }

    @Bean
    CorsConfigurationSource corsConfigurationSource(StudioProperties props) {
        CorsConfiguration c = new CorsConfiguration();
        c.setAllowedOrigins(props.corsOrigins());
        c.setAllowedMethods(List.of("GET", "POST", "PUT", "DELETE", "OPTIONS"));
        c.setAllowedHeaders(List.of("Authorization", "Content-Type"));
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", c);
        return source;
    }
}
