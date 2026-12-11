package cm.univ.dap417.gateway.web;

import cm.univ.dap417.gateway.error.ProblemWriter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Locale;

/**
 * Règle « tout chemin contenant /internal/ → 403 » (cahier §7, CONVENTIONS §1, test S04).
 * Appliquée AVANT l'authentification : même avec un jeton valide, même ADMIN, la route reste fermée.
 * Le chemin est examiné décodé (jusqu'à 3 fois), sans paramètres « ; » et sans tenir compte de la casse,
 * pour ne pas être contourné par {@code %69nternal}, {@code %2569nternal} ou {@code /Internal;x=1/}.
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE + 1)
public class InternalPathFilter implements WebFilter {

    private static final Logger log = LoggerFactory.getLogger(InternalPathFilter.class);

    private final ProblemWriter problems;

    public InternalPathFilter(ProblemWriter problems) {
        this.problems = problems;
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        if (isInternal(exchange.getRequest().getURI().getRawPath())) {
            log.warn("[{}] Appel externe refusé vers une route interne : {}", CorrelationIdFilter.correlationId(exchange),
                    exchange.getRequest().getURI().getRawPath());
            return problems.write(exchange, HttpStatus.FORBIDDEN, "INTERNAL_ROUTE",
                    "Cette route est réservée aux échanges entre services.");
        }
        return chain.filter(exchange);
    }

    static boolean isInternal(String rawPath) {
        if (rawPath == null) {
            return false;
        }
        String path = rawPath;
        for (int i = 0; i < 3; i++) {
            if (matches(path)) {
                return true;
            }
            String decoded;
            try {
                decoded = URLDecoder.decode(path.replace("+", "%2B"), StandardCharsets.UTF_8);
            } catch (IllegalArgumentException malformed) {
                return true; // encodage invalide : refusé par prudence
            }
            if (decoded.equals(path)) {
                break;
            }
            path = decoded;
        }
        return matches(path);
    }

    private static boolean matches(String path) {
        String normalized = path.toLowerCase(Locale.ROOT)
                .replaceAll(";[^/]*", "")   // paramètres de segment : /internal;x=1/
                .replace('\\', '/')
                .replaceAll("/+", "/");
        return normalized.contains("/internal/") || normalized.endsWith("/internal");
    }
}
