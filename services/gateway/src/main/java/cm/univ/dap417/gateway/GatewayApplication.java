package cm.univ.dap417.gateway;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

/**
 * API Gateway (lot M1, port 8080) : point d'entrée unique de la plateforme (cahier §5).
 * Routage vers les 6 services, validation du JWT, X-Correlation-Id, limitation de débit,
 * blocage de /internal/, délai de 3 s, santé des services.
 */
@SpringBootApplication
@ConfigurationPropertiesScan
public class GatewayApplication {
    public static void main(String[] args) {
        SpringApplication.run(GatewayApplication.class, args);
    }
}
