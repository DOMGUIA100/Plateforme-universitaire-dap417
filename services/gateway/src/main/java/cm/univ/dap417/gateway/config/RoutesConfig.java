package cm.univ.dap417.gateway.config;

import org.springframework.cloud.gateway.route.RouteLocator;
import org.springframework.cloud.gateway.route.builder.RouteLocatorBuilder;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * Une route par service déclaré dans {@code gateway.services}.
 * Les chemins sont transmis tels quels (pas de réécriture) : le service reçoit {@code /api/...}.
 */
@Configuration
public class RoutesConfig {

    @Bean
    RouteLocator routes(RouteLocatorBuilder builder, GatewayProperties properties) {
        RouteLocatorBuilder.Builder routes = builder.routes();
        for (GatewayProperties.ServiceRoute service : properties.services()) {
            routes.route(service.name(), r -> r
                    .path(service.paths().toArray(String[]::new))
                    // La Gateway gère CORS : on ne garde pas d'en-têtes CORS en double venant d'un service.
                    .filters(f -> f.dedupeResponseHeader(
                            "Access-Control-Allow-Origin Access-Control-Allow-Credentials Vary", "RETAIN_FIRST"))
                    .uri(service.uri()));
        }
        return routes.build();
    }
}
