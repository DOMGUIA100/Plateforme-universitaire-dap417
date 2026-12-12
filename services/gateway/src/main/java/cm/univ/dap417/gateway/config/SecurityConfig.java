package cm.univ.dap417.gateway.config;

import cm.univ.dap417.gateway.error.ProblemWriter;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.security.config.web.server.ServerHttpSecurity;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.oauth2.jwt.JwtValidators;
import org.springframework.security.oauth2.jwt.NimbusReactiveJwtDecoder;
import org.springframework.security.oauth2.jwt.ReactiveJwtDecoder;
import org.springframework.security.oauth2.server.resource.authentication.JwtAuthenticationToken;
import org.springframework.security.oauth2.server.resource.web.server.authentication.ServerBearerTokenAuthenticationConverter;
import org.springframework.security.web.server.SecurityWebFilterChain;
import org.springframework.security.web.server.util.matcher.OrServerWebExchangeMatcher;
import org.springframework.security.web.server.util.matcher.PathPatternParserServerWebExchangeMatcher;
import org.springframework.security.web.server.util.matcher.ServerWebExchangeMatcher;
import org.springframework.web.cors.CorsConfiguration;
import org.springframework.web.cors.reactive.CorsConfigurationSource;
import org.springframework.web.cors.reactive.UrlBasedCorsConfigurationSource;
import reactor.core.publisher.Mono;

import java.util.List;

/**
 * Sécurité de la Gateway (cahier §9, barrière 1).
 * <ul>
 *   <li>routes publiques : création de compte, connexion, catalogue des formations, callback signé de l'opérateur ;</li>
 *   <li>toutes les autres : JWT RS256 valide (signature avec la clé publique de l'Authentification, expiration, émetteur) ;</li>
 *   <li>{@code /api/admin/**} (servi par la Gateway elle-même) : rôle ADMIN.</li>
 * </ul>
 * Les rôles métier sont vérifiés par chaque service : la Gateway n'est qu'une première barrière.
 */
@Configuration
public class SecurityConfig {

    /** Routes ouvertes sans jeton (contrat : {@code security: []}). */
    static final ServerWebExchangeMatcher PUBLIC_ROUTES = new OrServerWebExchangeMatcher(
            new PathPatternParserServerWebExchangeMatcher("/api/auth/register", HttpMethod.POST),
            new PathPatternParserServerWebExchangeMatcher("/api/auth/login", HttpMethod.POST),
            new PathPatternParserServerWebExchangeMatcher("/api/auth/password/forgot", HttpMethod.POST),
            new PathPatternParserServerWebExchangeMatcher("/api/auth/password/reset", HttpMethod.POST),
            new PathPatternParserServerWebExchangeMatcher("/api/formations", HttpMethod.GET),
            new PathPatternParserServerWebExchangeMatcher("/api/payments/callback", HttpMethod.POST),
            new PathPatternParserServerWebExchangeMatcher("/actuator/health/**", HttpMethod.GET),
            new PathPatternParserServerWebExchangeMatcher("/actuator/health", HttpMethod.GET));

    @Bean
    SecurityWebFilterChain securityWebFilterChain(ServerHttpSecurity http, ReactiveJwtDecoder jwtDecoder,
                                                  ProblemWriter problems, CorsConfigurationSource cors) {
        return http
                .csrf(ServerHttpSecurity.CsrfSpec::disable)
                .httpBasic(ServerHttpSecurity.HttpBasicSpec::disable)
                .formLogin(ServerHttpSecurity.FormLoginSpec::disable)
                .logout(ServerHttpSecurity.LogoutSpec::disable)
                .cors(c -> c.configurationSource(cors))
                .authorizeExchange(auth -> auth
                        .pathMatchers(HttpMethod.OPTIONS).permitAll()
                        .matchers(PUBLIC_ROUTES).permitAll()
                        .pathMatchers("/api/admin/**").hasRole("ADMIN")
                        .anyExchange().authenticated())
                .oauth2ResourceServer(o -> o
                        .bearerTokenConverter(ignoringPublicRoutes())
                        .jwt(jwt -> jwt.jwtDecoder(jwtDecoder).jwtAuthenticationConverter(source -> Mono.just(
                                new JwtAuthenticationToken(source,
                                        List.of(new SimpleGrantedAuthority("ROLE_" + source.getClaimAsString("role"))),
                                        source.getSubject()))))
                        .authenticationEntryPoint((exchange, ex) -> {
                            exchange.getResponse().getHeaders().set("WWW-Authenticate", "Bearer");
                            return problems.write(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                                    "Authentification requise : connectez-vous pour continuer.");
                        })
                        .accessDeniedHandler((exchange, ex) -> problems.write(exchange, HttpStatus.FORBIDDEN,
                                "FORBIDDEN", "Vous n'avez pas les droits nécessaires pour cette action.")))
                .exceptionHandling(e -> e
                        .authenticationEntryPoint((exchange, ex) -> {
                            exchange.getResponse().getHeaders().set("WWW-Authenticate", "Bearer");
                            return problems.write(exchange, HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                                    "Authentification requise : connectez-vous pour continuer.");
                        })
                        .accessDeniedHandler((exchange, ex) -> problems.write(exchange, HttpStatus.FORBIDDEN,
                                "FORBIDDEN", "Vous n'avez pas les droits nécessaires pour cette action.")))
                .build();
    }

    /**
     * Sur une route publique, un jeton périmé envoyé par l'interface est ignoré au lieu de produire un 401 :
     * un utilisateur dont la session a expiré doit pouvoir se reconnecter.
     */
    private static org.springframework.security.web.server.authentication.ServerAuthenticationConverter ignoringPublicRoutes() {
        ServerBearerTokenAuthenticationConverter bearer = new ServerBearerTokenAuthenticationConverter();
        return exchange -> PUBLIC_ROUTES.matches(exchange)
                .flatMap(match -> match.isMatch() ? Mono.empty() : bearer.convert(exchange));
    }

    /** Clé publique lue sur le JWK Set du service Authentification (mise en cache, relue si la clé change). */
    @Bean
    ReactiveJwtDecoder jwtDecoder(org.springframework.boot.autoconfigure.security.oauth2.resource.OAuth2ResourceServerProperties resource,
                                  GatewayProperties properties) {
        NimbusReactiveJwtDecoder decoder = NimbusReactiveJwtDecoder.withJwkSetUri(resource.getJwt().getJwkSetUri()).build();
        decoder.setJwtValidator(JwtValidators.createDefaultWithIssuer(properties.jwtIssuer()));
        return decoder;
    }

    /** CORS limité à l'interface (cahier §9, barrière 5). */
    @Bean
    CorsConfigurationSource corsConfigurationSource(GatewayProperties properties) {
        CorsConfiguration cors = new CorsConfiguration();
        cors.setAllowedOrigins(properties.corsAllowedOrigins());
        cors.setAllowedMethods(List.of("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"));
        cors.setAllowedHeaders(List.of("Authorization", "Content-Type", "Accept", "Idempotency-Key", "X-Correlation-Id"));
        cors.setExposedHeaders(List.of("X-Correlation-Id", "Retry-After", "Location"));
        cors.setAllowCredentials(false);
        cors.setMaxAge(3600L);
        UrlBasedCorsConfigurationSource source = new UrlBasedCorsConfigurationSource();
        source.registerCorsConfiguration("/**", cors);
        return source;
    }
}
