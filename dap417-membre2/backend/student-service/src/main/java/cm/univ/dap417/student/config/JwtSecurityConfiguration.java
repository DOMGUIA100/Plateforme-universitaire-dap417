
package cm.univ.dap417.student.config;

import cm.univ.dap417.student.common.AppPrincipal;
import com.nimbusds.jose.JWSAlgorithm;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Profile;
import org.springframework.core.convert.converter.Converter;
import org.springframework.http.HttpMethod;
import org.springframework.security.authentication.AbstractAuthenticationToken;
import org.springframework.security.config.annotation.web.builders.HttpSecurity;
import org.springframework.security.config.http.SessionCreationPolicy;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.security.oauth2.jwt.NimbusJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationConverter;
import org.springframework.security.web.SecurityFilterChain;

import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.*;

@Configuration
@Profile("!demo")
public class JwtSecurityConfiguration {
    @Bean
    JwtDecoder jwtDecoder(@Value("${security.jwt.secret}") String secret) {
        byte[] keyBytes = secret.getBytes(StandardCharsets.UTF_8);
        if (keyBytes.length < 32) throw new IllegalStateException("JWT_SECRET doit contenir au moins 32 octets.");
        return NimbusJwtDecoder.withSecretKey(new SecretKeySpec(keyBytes, "HmacSHA256"))
                .macAlgorithm(org.springframework.security.oauth2.jose.jws.MacAlgorithm.HS256).build();
    }

    @Bean
    SecurityFilterChain jwtFilterChain(HttpSecurity http, JwtDecoder decoder) throws Exception {
        http.csrf(csrf -> csrf.disable())
            .sessionManagement(s -> s.sessionCreationPolicy(SessionCreationPolicy.STATELESS))
            .authorizeHttpRequests(a -> a
                .requestMatchers("/actuator/health", "/v3/api-docs/**", "/swagger-ui/**").permitAll()
                .requestMatchers(HttpMethod.GET, "/api/students/internal/**").permitAll()
                .anyRequest().authenticated())
            .oauth2ResourceServer(o -> o.jwt(j -> j.decoder(decoder).jwtAuthenticationConverter(principalConverter())));
        return http.build();
    }

    private Converter<Jwt, AbstractAuthenticationToken> principalConverter() {
        return jwt -> {
            Set<String> roles = new HashSet<>();
            Object role = jwt.getClaims().get("role");
            if (role instanceof String value && !value.isBlank()) roles.add(normalize(value));
            Object rolesClaim = jwt.getClaims().get("roles");
            if (rolesClaim instanceof Collection<?> values) values.forEach(v -> roles.add(normalize(String.valueOf(v))));
            if (roles.isEmpty()) {
                Object authorities = jwt.getClaims().get("authorities");
                if (authorities instanceof Collection<?> values) values.forEach(v -> roles.add(normalize(String.valueOf(v))));
            }
            UUID userId = UUID.fromString(jwt.getSubject());
            AppPrincipal principal = new AppPrincipal(userId, jwt.getClaimAsString("email"), Set.copyOf(roles));
            var granted = roles.stream().map(SimpleGrantedAuthority::new).toList();
            return new org.springframework.security.authentication.UsernamePasswordAuthenticationToken(principal, "", granted);
        };
    }
    private String normalize(String value) {
        String v = value.trim();
        return v.startsWith("ROLE_") ? v : "ROLE_" + v;
    }
}
