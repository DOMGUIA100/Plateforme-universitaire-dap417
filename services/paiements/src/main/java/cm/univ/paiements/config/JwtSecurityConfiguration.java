
package cm.univ.paiements.config;

import cm.univ.paiements.common.AppPrincipal;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;

import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.core.DelegatingOAuth2TokenValidator;
import org.springframework.security.oauth2.core.OAuth2TokenValidator;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtException;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;

import java.util.HashSet;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

@Configuration
@Profile("!demo")
public class JwtSecurityConfiguration {

    @Bean
    JwtDecoder jwtDecoder(
            @Value("${spring.security.oauth2.resourceserver.jwt.jwk-set-uri}") String jwkSetUri,
            @Value("${security.jwt.issuer:dap417-auth}") String issuer) {

        NimbusJwtDecoder decoder = NimbusJwtDecoder
                .withJwkSetUri(jwkSetUri)
                .jwsAlgorithm(SignatureAlgorithm.RS256)
                .build();

        OAuth2TokenValidator<Jwt> validator =
                new DelegatingOAuth2TokenValidator<>(
                        JwtValidators.createDefaultWithIssuer(issuer)
                );

        decoder.setJwtValidator(validator);
        return decoder;
    }

    @Bean
    SecurityFilterChain jwtFilterChain(
            HttpSecurity http,
            JwtDecoder decoder,
            SecurityProblemHandlers securityProblemHandlers
    ) throws Exception {

        http.csrf(csrf -> csrf.disable())
            .sessionManagement(session ->
                    session.sessionCreationPolicy(SessionCreationPolicy.STATELESS)
            )
            .exceptionHandling(exceptions -> exceptions
                    .authenticationEntryPoint(
                            securityProblemHandlers.authenticationEntryPoint()
                    )
                    .accessDeniedHandler(
                            securityProblemHandlers.accessDeniedHandler()
                    )
            )
            .authorizeHttpRequests(auth -> auth
                    .requestMatchers(
                            "/actuator/health",
                            "/v3/api-docs/**",
                            "/swagger-ui/**"
                    ).permitAll()
                    .requestMatchers(
                            HttpMethod.POST,
                            "/api/payments/callback"
                    ).permitAll()
                    .requestMatchers(
                            HttpMethod.GET,
                            "/api/payments/internal/by-enrollment/*"
                    ).permitAll()
                    .requestMatchers(
                            HttpMethod.POST,
                            "/api/payments/internal/flag-rejected-enrollment"
                    ).permitAll()
                    .anyRequest().authenticated()
            )
            .oauth2ResourceServer(oauth -> oauth
                    .authenticationEntryPoint(
                            securityProblemHandlers.authenticationEntryPoint()
                    )
                    .accessDeniedHandler(
                            securityProblemHandlers.accessDeniedHandler()
                    )
                    .jwt(jwt -> jwt
                            .decoder(decoder)
                            .jwtAuthenticationConverter(principalConverter())
                    )
            );

        return http.build();
    }

    private Converter<Jwt, AbstractAuthenticationToken> principalConverter() {
        return jwt -> {
            Set<String> roles = new HashSet<>();

            Object role = jwt.getClaims().get("role");
            if (role instanceof String value && !value.isBlank()) {
                roles.add(normalize(value));
            }

            String subject = jwt.getSubject();

            if (subject == null || subject.isBlank()) {
                throw new JwtException(
                        "Le sujet du JWT est obligatoire."
                );
            }

            UUID userId;
            try {
                userId = UUID.fromString(subject);
            } catch (IllegalArgumentException exception) {
                throw new JwtException(
                        "Le sujet du JWT doit être un UUID valide.",
                        exception
                );
            }

            AppPrincipal principal = new AppPrincipal(
                    userId,
                    jwt.getClaimAsString("email"),
                    Set.copyOf(roles)
            );

            var authorities = roles.stream()
                    .map(SimpleGrantedAuthority::new)
                    .toList();

            return new UsernamePasswordAuthenticationToken(
                    principal,
                    "",
                    authorities
            );
        };
    }

    private String normalize(String value) {
        String normalized = value.trim().toUpperCase(Locale.ROOT);
        return normalized.startsWith("ROLE_")
                ? normalized
                : "ROLE_" + normalized;
    }
}
