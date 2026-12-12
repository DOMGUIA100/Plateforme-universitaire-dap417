package cm.univ.dap417.student.service;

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
import java.util.HashMap;
import java.util.Map;

/**
 * Signale au service Inscriptions chaque pièce vérifiée, pour qu'il mette à jour la demande active
 * (pièce refusée : INCOMPLET ; pièce acceptée après correction : de nouveau SOUMIS).
 * Sans réponse, la demande reste en l'état : la validation revérifie de toute façon les pièces (RG2).
 */
@Component
public class EnrollmentSyncClient {
    private static final Logger log = LoggerFactory.getLogger(EnrollmentSyncClient.class);
    private final RestClient client;
    private final String token;
    private final String path;

    public EnrollmentSyncClient(
            @Value("${partners.enrollments.url}") String url,
            @Value("${security.internal-token}") String token,
            @Value("${partners.enrollments.document-reviewed-path}") String path) {
        HttpClient httpClient = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(1)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(3));
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
        this.token = token;
        this.path = path;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(DocumentReviewed event) {
        Map<String, Object> body = new HashMap<>();
        body.put("studentUserId", event.studentUserId().toString());
        body.put("docType", event.docType());
        body.put("status", event.status());
        body.put("reason", event.reason());
        body.put("reviewedBy", event.reviewedBy() == null ? null : event.reviewedBy().toString());
        try {
            client.post().uri(path)
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", event.correlationId() == null ? "" : event.correlationId())
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
        } catch (RestClientException ex) {
            log.warn("Demande d'inscription non mise à jour après vérification de pièce, correlationId={}", event.correlationId());
        }
    }
}
