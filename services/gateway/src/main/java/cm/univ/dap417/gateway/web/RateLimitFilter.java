package cm.univ.dap417.gateway.web;

import cm.univ.dap417.gateway.config.GatewayProperties;
import cm.univ.dap417.gateway.error.ProblemWriter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.cloud.gateway.filter.GatewayFilterChain;
import org.springframework.cloud.gateway.filter.GlobalFilter;
import org.springframework.core.Ordered;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpMethod;
import org.springframework.http.HttpStatus;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;

import java.net.InetSocketAddress;
import java.security.Principal;
import java.util.Set;

/**
 * Limitation de débit (cahier §9, barrière 5 ; contrat : réponse 429 + Retry-After).
 * <ul>
 *   <li>connexion et création de compte : {@code login-per-minute} par adresse IP (essais de mots de passe en série) ;</li>
 *   <li>autres routes : {@code requests-per-second} (rafale {@code burst}) par utilisateur connecté, sinon par adresse IP.</li>
 * </ul>
 * Appliquée après l'authentification : l'identité vient du JWT déjà vérifié.
 */
@Component
public class RateLimitFilter implements GlobalFilter, Ordered {

    private static final Logger log = LoggerFactory.getLogger(RateLimitFilter.class);
    // Mots de passe : connexion, création de compte, changement et réinitialisation (essais en série, envoi d'e-mails).
    private static final Set<String> LOGIN_PATHS = Set.of("/api/auth/login", "/api/auth/register",
            "/api/auth/password", "/api/auth/password/forgot", "/api/auth/password/reset");

    private final TokenBucketLimiter general;
    private final TokenBucketLimiter login;
    private final boolean trustForwardedFor;
    private final ProblemWriter problems;

    public RateLimitFilter(GatewayProperties properties, ProblemWriter problems) {
        GatewayProperties.RateLimit limits = properties.rateLimit();
        this.general = new TokenBucketLimiter(limits.burst(), limits.requestsPerSecond());
        this.login = new TokenBucketLimiter(limits.loginPerMinute(), limits.loginPerMinute() / 60d);
        this.trustForwardedFor = properties.trustForwardedFor();
        this.problems = problems;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, GatewayFilterChain chain) {
        ServerHttpRequest request = exchange.getRequest();
        if (HttpMethod.POST.equals(request.getMethod()) && LOGIN_PATHS.contains(request.getPath().value())) {
            return check(exchange, chain, login, "login:" + clientAddress(request));
        }
        return exchange.getPrincipal()
                .map(Principal::getName)
                .map(sub -> "user:" + sub)
                .defaultIfEmpty("ip:" + clientAddress(request))
                .flatMap(key -> check(exchange, chain, general, key));
    }

    private Mono<Void> check(ServerWebExchange exchange, GatewayFilterChain chain, TokenBucketLimiter limiter, String key) {
        long retryAfter = limiter.tryAcquire(key);
        if (retryAfter == 0) {
            return chain.filter(exchange);
        }
        log.warn("[{}] Limite de débit dépassée pour {}", CorrelationIdFilter.correlationId(exchange), key);
        exchange.getResponse().getHeaders().set(HttpHeaders.RETRY_AFTER, Long.toString(retryAfter));
        return problems.write(exchange, HttpStatus.TOO_MANY_REQUESTS, "TOO_MANY_REQUESTS",
                "Trop de demandes en peu de temps. Patientez quelques secondes puis réessayez.");
    }

    /** Adresse du client ; derrière Nginx (production), la première adresse de X-Forwarded-For. */
    String clientAddress(ServerHttpRequest request) {
        if (trustForwardedFor) {
            String forwarded = request.getHeaders().getFirst("X-Forwarded-For");
            if (forwarded != null && !forwarded.isBlank()) {
                return forwarded.split(",")[0].trim();
            }
        }
        InetSocketAddress remote = request.getRemoteAddress();
        return remote == null || remote.getAddress() == null ? "inconnue" : remote.getAddress().getHostAddress();
    }

    /** Juste avant le routage, après les filtres de la Gateway qui préparent la requête. */
    @Override
    public int getOrder() {
        return Ordered.HIGHEST_PRECEDENCE + 10;
    }
}
