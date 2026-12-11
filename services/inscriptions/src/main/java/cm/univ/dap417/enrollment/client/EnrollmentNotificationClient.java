package cm.univ.dap417.enrollment.client;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

@Component
public class EnrollmentNotificationClient {
    private static final Logger log = LoggerFactory.getLogger(EnrollmentNotificationClient.class);
    private final RestClient client;
    private final String token;
    private final String financeUserId;
    private final String internalPath;

    public EnrollmentNotificationClient(
            @Value("${partners.notifications.url:http://localhost:8086}") String url,
            @Value("${security.internal-token:dev-internal-token-change-me-32chars}") String token,
            @Value("${partners.notifications.finance-user-id:}") String financeUserId,
            @Value("${partners.notifications.internal-path:/api/notifications/internal}") String internalPath) {
        HttpClient httpClient = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(1)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(1));
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
        this.token = token;
        this.financeUserId = financeUserId;
        this.internalPath = internalPath;
    }

    public void notifyStudent(UUID userId, String email, String event, String title, String message, String correlationId) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("recipientUserId", userId.toString());
        body.put("recipientEmail", email == null ? "" : email);
        body.put("sourceService", "enrollment-service");
        body.put("eventType", event);
        body.put("title", title);
        body.put("message", message);
        body.put("channel", "IN_APP");
        send(body, correlationId);
    }

    public void notifyFinance(String message, String correlationId) {
        if (financeUserId == null || financeUserId.isBlank()) {
            log.warn("Alerte financière à configurer : renseigner FINANCE_AGENT_USER_ID. {}", message);
            return;
        }
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("recipientUserId", financeUserId);
        body.put("recipientEmail", "");
        body.put("sourceService", "enrollment-service");
        body.put("eventType", "FINANCIAL_ALERT");
        body.put("title", "Vérification financière requise après rejet d'inscription");
        body.put("message", message);
        body.put("channel", "IN_APP");
        send(body, correlationId);
    }

    private void send(Map<String, Object> body, String correlationId) {
        try {
            client.post().uri(internalPath)
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", correlationId == null ? "" : correlationId)
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
        } catch (RestClientException ex) {
            log.warn("Notification non envoyée (best-effort), correlationId={}", correlationId);
        }
    }
}
