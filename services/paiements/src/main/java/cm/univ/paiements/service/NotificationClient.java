package cm.univ.paiements.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Envoi au service Notifications (RG7), après validation de la transaction et sans bloquer le paiement :
 * un service Notifications en panne ne fait jamais échouer un paiement (best effort, journalisé).
 */
@Component
public class NotificationClient {
    private static final Logger log = LoggerFactory.getLogger(NotificationClient.class);
    private final RestClient client;
    private final String token;
    private final String internalPath;

    public NotificationClient(@Value("${partners.notifications.url}") String url,
                              @Value("${security.internal-token}") String token,
                              @Value("${partners.notifications.internal-path}") String internalPath) {
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(1)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(2));
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
        this.token = token;
        this.internalPath = internalPath;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(PaymentNotification n) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("recipientUserId", n.userId().toString());
        body.put("recipientEmail", n.email() == null ? "" : n.email());
        body.put("sourceService", "payment-service");
        body.put("eventType", n.eventType());
        body.put("title", n.title());
        body.put("message", n.message());
        body.put("channel", "IN_APP");
        try {
            client.post().uri(internalPath)
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", n.correlationId() == null ? "" : n.correlationId())
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
        } catch (RestClientException e) {
            log.warn("Notification {} non envoyée (best effort), correlationId={}", n.eventType(), n.correlationId());
        }
    }
}
