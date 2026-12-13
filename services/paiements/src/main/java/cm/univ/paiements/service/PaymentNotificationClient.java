
package cm.univ.paiements.service;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.HashMap;
import java.util.Map;
import java.util.UUID;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

@Component
public class PaymentNotificationClient {

    private static final Logger log =
            LoggerFactory.getLogger(PaymentNotificationClient.class);

    private final RestClient client;
    private final String token;
    private final String internalPath;

    public PaymentNotificationClient(
            @Value("${partners.notifications.url:http://localhost:8086}") String url,
            @Value("${security.internal-token}") String token,
            @Value("${partners.notifications.internal-path:/api/notifications/internal}") String internalPath) {

        HttpClient httpClient = HttpClient.newBuilder()
                .version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(1))
                .build();

        JdkClientHttpRequestFactory factory =
                new JdkClientHttpRequestFactory(httpClient);

        factory.setReadTimeout(Duration.ofSeconds(1));

        this.client = RestClient.builder()
                .baseUrl(url)
                .requestFactory(factory)
                .build();

        this.token = token;
        this.internalPath = internalPath;
    }

    public void notifyStudent(
            UUID userId,
            String event,
            String title,
            String message,
            String correlationId) {

        if (userId == null) {
            log.warn("Notification ignorée : identifiant étudiant absent.");
            return;
        }

        Map<String, Object> body = new HashMap<>();
        body.put("recipientUserId", userId.toString());
        body.put("recipientEmail", "");
        body.put("sourceService", "payment-service");
        body.put("eventType", event);
        body.put("title", title);
        body.put("message", message);
        body.put("channel", "IN_APP");

        try {
            var request = client.post()
                    .uri(internalPath)
                    .header("X-Internal-Service-Token", token);

            if (correlationId != null && !correlationId.isBlank()) {
                request.header("X-Correlation-Id", correlationId);
            }

            request.contentType(MediaType.APPLICATION_JSON)
                    .body(body)
                    .retrieve()
                    .toBodilessEntity();

        } catch (RestClientException ex) {
            log.warn(
                    "Notification non envoyée (best-effort), correlationId={}, cause={}",
                    correlationId,
                    ex.getMessage()
            );
        }
    }
}
