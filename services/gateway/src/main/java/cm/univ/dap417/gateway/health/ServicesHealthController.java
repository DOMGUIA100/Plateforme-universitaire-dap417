package cm.univ.dap417.gateway.health;

import cm.univ.dap417.gateway.config.GatewayProperties;
import cm.univ.dap417.gateway.config.GatewayProperties.ServiceRoute;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.http.MediaType;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.reactive.function.client.WebClient;
import reactor.core.publisher.Flux;
import reactor.core.publisher.Mono;

import java.time.Clock;
import java.time.Instant;
import java.util.List;

/**
 * Santé des services pour l'écran d'administration (BF13 ; contrat : getServicesHealth).
 * Interroge {@code /actuator/health} de chaque service en parallèle, 2 s au plus chacun.
 * Répond toujours 200 : un service en panne est une information, pas une erreur.
 */
@RestController
public class ServicesHealthController {

    private final GatewayProperties properties;
    private final WebClient client;
    private final Clock clock = Clock.systemUTC();

    public ServicesHealthController(GatewayProperties properties, WebClient.Builder builder) {
        this.properties = properties;
        this.client = builder.build();
    }

    @GetMapping(value = "/api/admin/services/health", produces = MediaType.APPLICATION_JSON_VALUE)
    public Mono<ServicesHealth> health() {
        return Flux.fromIterable(properties.services())
                .flatMapSequential(this::check)
                .collectList()
                .map(services -> new ServicesHealth(clock.instant(), services));
    }

    private Mono<ServiceHealth> check(ServiceRoute service) {
        long start = System.nanoTime();
        return client.get().uri(service.uri() + "/actuator/health")
                .accept(MediaType.APPLICATION_JSON)
                .retrieve()
                .bodyToMono(JsonNode.class)
                .timeout(properties.healthTimeout())
                .map(body -> {
                    boolean up = "UP".equals(body.path("status").asText());
                    Long latency = up ? (System.nanoTime() - start) / 1_000_000 : null;
                    return new ServiceHealth(service.name(), service.label(), up ? "UP" : "DOWN", latency);
                })
                .onErrorResume(e -> Mono.just(new ServiceHealth(service.name(), service.label(), "DOWN", null)));
    }

    public record ServicesHealth(Instant checkedAt, List<ServiceHealth> services) {
    }

    /** {@code latencyMs} est toujours présent, à {@code null} pour un service en panne (contrat). */
    @com.fasterxml.jackson.annotation.JsonInclude(com.fasterxml.jackson.annotation.JsonInclude.Include.ALWAYS)
    public record ServiceHealth(String name, String label, String status, Long latencyMs) {
    }
}
