package cm.univ.dap417.gateway.error;

import cm.univ.dap417.gateway.config.GatewayProperties;
import cm.univ.dap417.gateway.web.CorrelationIdFilter;
import io.netty.channel.ConnectTimeoutException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.web.reactive.error.ErrorWebExceptionHandler;
import org.springframework.cloud.gateway.route.Route;
import org.springframework.cloud.gateway.support.ServerWebExchangeUtils;
import org.springframework.core.annotation.Order;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;
import org.springframework.web.server.ResponseStatusException;
import org.springframework.web.server.ServerWebExchange;
import reactor.core.publisher.Mono;
import reactor.netty.http.client.PrematureCloseException;

import java.net.ConnectException;
import java.net.UnknownHostException;
import java.nio.channels.ClosedChannelException;
import java.util.concurrent.TimeoutException;

/**
 * Erreurs de la Gateway au format Problem (N4), sans détail technique.
 * Cahier §10 : un service arrêté, injoignable ou trop lent (plus de 3 s) donne un <b>503</b> nommant le service.
 * Les réponses d'erreur des services eux-mêmes (404, 409, 422…) ne passent pas ici : elles sont transmises telles quelles.
 */
@Component
@Order(-2) // avant le gestionnaire par défaut de Spring Boot (-1)
public class GatewayErrorHandler implements ErrorWebExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GatewayErrorHandler.class);

    private final ProblemWriter problems;
    private final GatewayProperties properties;

    public GatewayErrorHandler(ProblemWriter problems, GatewayProperties properties) {
        this.problems = problems;
        this.properties = properties;
    }

    @Override
    public Mono<Void> handle(ServerWebExchange exchange, Throwable ex) {
        if (exchange.getResponse().isCommitted()) {
            return Mono.error(ex);
        }
        String id = CorrelationIdFilter.correlationId(exchange);
        if (isUnavailable(ex)) {
            String label = serviceLabel(exchange);
            log.warn("[{}] Service {} indisponible ou trop lent : {}", id, label, ex.toString());
            return problems.write(exchange, HttpStatus.SERVICE_UNAVAILABLE, "SERVICE_UNAVAILABLE",
                    "Le service " + label + " est momentanément indisponible. Réessayez dans quelques instants.");
        }
        if (ex instanceof ResponseStatusException status) {
            HttpStatus code = HttpStatus.resolve(status.getStatusCode().value());
            if (code == null) {
                code = HttpStatus.INTERNAL_SERVER_ERROR;
            }
            return switch (code) {
                case NOT_FOUND -> problems.write(exchange, code, "NOT_FOUND", "Ressource introuvable.");
                case METHOD_NOT_ALLOWED -> problems.write(exchange, code, "METHOD_NOT_ALLOWED",
                        "Méthode non autorisée sur cette ressource.");
                case PAYLOAD_TOO_LARGE -> problems.write(exchange, code, "PAYLOAD_TOO_LARGE",
                        "La requête est trop volumineuse.");
                case UNSUPPORTED_MEDIA_TYPE -> problems.write(exchange, code, "UNSUPPORTED_MEDIA_TYPE",
                        "Format de contenu non accepté.");
                case BAD_REQUEST -> problems.write(exchange, code, "BAD_REQUEST", "La requête est mal formée.");
                default -> unexpected(exchange, ex, id);
            };
        }
        return unexpected(exchange, ex, id);
    }

    private Mono<Void> unexpected(ServerWebExchange exchange, Throwable ex, String id) {
        log.error("[{}] Erreur inattendue de la Gateway", id, ex);
        return problems.write(exchange, HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                "Une erreur inattendue est survenue. Réessayez plus tard.");
    }

    /** Service arrêté, absent du réseau, connexion coupée, ou délai de réponse dépassé (504 de la Gateway). */
    static boolean isUnavailable(Throwable ex) {
        if (ex instanceof ResponseStatusException status
                && status.getStatusCode().value() == HttpStatus.GATEWAY_TIMEOUT.value()) {
            return true;
        }
        for (Throwable t = ex; t != null; t = t.getCause()) {
            if (t instanceof ConnectException || t instanceof ConnectTimeoutException
                    || t instanceof UnknownHostException || t instanceof TimeoutException
                    || t instanceof PrematureCloseException || t instanceof ClosedChannelException) {
                return true;
            }
            if (t.getCause() == t) {
                break;
            }
        }
        return false;
    }

    private String serviceLabel(ServerWebExchange exchange) {
        Route route = exchange.getAttribute(ServerWebExchangeUtils.GATEWAY_ROUTE_ATTR);
        if (route == null) {
            return "demandé";
        }
        return properties.service(route.getId()).map(GatewayProperties.ServiceRoute::label).orElse(route.getId());
    }
}
