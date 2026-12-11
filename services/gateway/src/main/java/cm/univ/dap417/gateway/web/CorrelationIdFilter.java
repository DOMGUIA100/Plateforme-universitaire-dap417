package cm.univ.dap417.gateway.web;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.core.Ordered;
import org.springframework.core.annotation.Order;
import org.springframework.http.server.reactive.ServerHttpRequest;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ServerWebExchange;
import org.springframework.web.server.WebFilter;
import org.springframework.web.server.WebFilterChain;
import reactor.core.publisher.Mono;

import java.util.UUID;
import java.util.regex.Pattern;

/**
 * Premier filtre de chaque requête (cahier §7.1 et §13.4).
 * <ul>
 *   <li>X-Correlation-Id : repris s'il est sûr, sinon généré ; transmis au service et renvoyé au client ;</li>
 *   <li>en-têtes réservés aux appels entre services retirés de toute requête externe
 *       (X-Internal-Service-Token, X-User-Id) : un client ne peut pas se faire passer pour un service ;</li>
 *   <li>une ligne de journal par requête : identifiant, méthode, chemin, code, durée.</li>
 * </ul>
 */
@Component
@Order(Ordered.HIGHEST_PRECEDENCE)
public class CorrelationIdFilter implements WebFilter {

    public static final String HEADER = "X-Correlation-Id";
    public static final String ATTRIBUTE = CorrelationIdFilter.class.getName() + ".id";
    static final String[] STRIPPED_HEADERS = {"X-Internal-Service-Token", "X-User-Id"};

    private static final Logger log = LoggerFactory.getLogger("gateway.access");
    private static final Pattern SAFE = Pattern.compile("[A-Za-z0-9-]{1,64}");

    public static String correlationId(ServerWebExchange exchange) {
        Object id = exchange.getAttribute(ATTRIBUTE);
        return id == null ? "" : id.toString();
    }

    @Override
    public Mono<Void> filter(ServerWebExchange exchange, WebFilterChain chain) {
        String received = exchange.getRequest().getHeaders().getFirst(HEADER);
        String id = received != null && SAFE.matcher(received).matches() ? received : UUID.randomUUID().toString();
        exchange.getAttributes().put(ATTRIBUTE, id);
        exchange.getResponse().getHeaders().set(HEADER, id);

        ServerHttpRequest request = exchange.getRequest().mutate().headers(headers -> {
            headers.set(HEADER, id);
            for (String name : STRIPPED_HEADERS) {
                headers.remove(name);
            }
        }).build();

        long start = System.nanoTime();
        return chain.filter(exchange.mutate().request(request).build())
                .doFinally(signal -> log.info("[{}] {} {} -> {} ({} ms)", id, request.getMethod(),
                        request.getPath().value(), exchange.getResponse().getStatusCode(),
                        (System.nanoTime() - start) / 1_000_000));
    }
}
