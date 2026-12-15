package cm.univ.paiements.service;

import cm.univ.paiements.common.ApiException;
import cm.univ.paiements.dto.EnrollmentPaymentContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

/**
 * Dialogue avec le service Inscriptions :
 * <ul>
 *   <li>avant un paiement, la demande est lue (propriétaire, statut, frais) ; sans réponse, aucun paiement n'est
 *       créé (503 explicite) plutôt que d'encaisser un montant non vérifié ;</li>
 *   <li>après une confirmation, Inscriptions est prévenu (best effort) : l'historique du dossier l'affiche aussitôt.</li>
 * </ul>
 */
@Component
public class EnrollmentClient {
    private static final Logger log = LoggerFactory.getLogger(EnrollmentClient.class);
    private final RestClient client;
    private final String token;

    public EnrollmentClient(@Value("${partners.enrollments.url}") String url,
                            @Value("${security.internal-token}") String token) {
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(1)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(3));
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
        this.token = token;
    }

    public EnrollmentPaymentContext paymentContext(UUID enrollmentId) {
        try {
            EnrollmentPaymentContext context = client.get()
                    .uri("/api/enrollments/internal/{id}/payment-context", enrollmentId)
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", correlationId())
                    .retrieve().body(EnrollmentPaymentContext.class);
            if (context == null) throw unavailable();
            return context;
        } catch (HttpClientErrorException.NotFound e) {
            throw new ApiException(HttpStatus.NOT_FOUND, "ENROLLMENT_NOT_FOUND",
                    "Cette demande d'inscription est introuvable : rechargez la page Paiements.");
        } catch (RestClientException e) {
            log.warn("Inscriptions injoignable pour la demande {} : {}", enrollmentId, e.getMessage());
            throw unavailable();
        }
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void confirmed(PaymentConfirmed event) {
        try {
            client.post().uri("/api/enrollments/internal/payment-confirmed")
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", event.correlationId() == null ? "" : event.correlationId())
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("enrollmentId", event.enrollmentId().toString(), "paymentRef", event.paymentRef()))
                    .retrieve().toBodilessEntity();
        } catch (RestClientException e) {
            log.warn("Inscriptions non prévenu du paiement {} (best effort) : {}", event.paymentRef(), e.getMessage());
        }
    }

    private static ApiException unavailable() {
        return ApiException.unavailable("Impossible de vérifier votre demande d'inscription pour le moment. "
                + "Aucun montant n'a été débité : réessayez dans quelques minutes.");
    }

    private static String correlationId() {
        String id = MDC.get("correlationId");
        return id == null ? "" : id;
    }
}
