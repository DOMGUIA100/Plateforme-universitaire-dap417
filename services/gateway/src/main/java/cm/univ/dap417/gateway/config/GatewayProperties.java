package cm.univ.dap417.gateway.config;

import org.springframework.boot.context.properties.ConfigurationProperties;

import java.time.Duration;
import java.util.List;
import java.util.Optional;

/**
 * Configuration de la Gateway (application.yml, préfixe {@code gateway}).
 *
 * @param services liste unique des services : elle sert au routage ET à l'écran de santé
 */
@ConfigurationProperties("gateway")
public record GatewayProperties(
        String jwtIssuer,
        boolean trustForwardedFor,
        List<String> corsAllowedOrigins,
        Duration healthTimeout,
        RateLimit rateLimit,
        List<ServiceRoute> services) {

    /** Un service derrière la Gateway : nom technique, libellé affiché, adresse interne, chemins publics. */
    public record ServiceRoute(String name, String label, String uri, List<String> paths) {
    }

    public record RateLimit(int requestsPerSecond, int burst, int loginPerMinute) {
    }

    public Optional<ServiceRoute> service(String name) {
        return services.stream().filter(s -> s.name().equals(name)).findFirst();
    }
}
