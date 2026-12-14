package cm.univ.dap417.enrollment.config;

import cm.univ.dap417.enrollment.common.AppPrincipal;
import cm.univ.dap417.enrollment.common.SecurityProblemHandlers;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jose.jws.SignatureAlgorithm;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.web.SecurityFilterChain;

import java.util.List;
import java.util.Set;
import java.util.UUID;

/**
 * Jetons RS256 du service Authentification uniquement : clés publiques lues dans son JWKS,
 * émetteur vérifié. L'identité vient de {@code sub}, le rôle du claim {@code role} (CONVENTIONS §2).
 */
@Configuration
public class JwtSecurityConfiguration {
    @Bean
    JwtDecoder jwtDecoder(@Value("${security.jwt.jwk-set-uri}") String jwkSetUri,
                          @Value("${security.jwt.issuer}") String issuer) {
        NimbusJwtDecoder decoder = NimbusJwtDecoder.withJwkSetUri(jwkSetUri)
                .jwsAlgorithm(SignatureAlgorithm.RS256)
                .build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(issuer));
        return decoder;
    }

    @Bean
    SecurityFilterChain jwtFilterChain(HttpSecurity http, JwtDecoder decoder,
                                       SecurityProblemHandlers problems) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/actuator/health/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/formations").permitAll()
                // Route interne : protégée par X-Internal-Service-Token (contrôleur) et bloquée par la Gateway.
                .requestMatchers(HttpMethod.POST, "/api/enrollments/internal/**").permitAll()
                .anyRequest().authenticated())
            .exceptionHandling(e -> e
                .authenticationEntryPoint(problems.authenticationEntryPoint())
                .accessDeniedHandler(problems.accessDeniedHandler()))
            .oauth2ResourceServer(o -> o
                .authenticationEntryPoint(problems.authenticationEntryPoint())
                .accessDeniedHandler(problems.accessDeniedHandler())
                .jwt(j -> j.decoder(decoder).jwtAuthenticationConverter(principalConverter())));
        return http.build();
    }

    static Converter<Jwt, AbstractAuthenticationToken> principalConverter() {
        return jwt -> {
            String role = jwt.getClaimAsString("role");
            List<SimpleGrantedAuthority> granted = role == null || role.isBlank()
                    ? List.of()
                    : List.of(new SimpleGrantedAuthority("ROLE_" + role));
            Set<String> roles = Set.copyOf(granted.stream().map(SimpleGrantedAuthority::getAuthority).toList());
            AppPrincipal principal = new AppPrincipal(UUID.fromString(jwt.getSubject()), jwt.getClaimAsString("email"), roles,
                    jwt.getClaimAsString("name"));
            return new UsernamePasswordAuthenticationToken(principal, jwt, granted);
        };
    }
}
