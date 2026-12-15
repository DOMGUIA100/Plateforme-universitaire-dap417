package cm.univ.resultats.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.ParameterizedTypeReference;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Notifie chaque étudiant concerné par une publication (RG7), après validation de la transaction et hors du fil
 * de la requête : une publication de 80 étudiants ne fait pas attendre l'agent. L'adresse e-mail vient du dossier
 * étudiant (route interne du service Étudiants) ; best effort : un service indisponible ne bloque jamais la
 * publication, la notification part alors sans e-mail ou n'est que journalisée.
 */
@Component
public class NotificationClient {
    private static final Logger log = LoggerFactory.getLogger(NotificationClient.class);
    private final RestClient notifications;
    private final RestClient students;
    private final String token;
    private final String internalPath;
    private final String dossierPath;

    public NotificationClient(@Value("${partners.notifications.url}") String notificationsUrl,
                              @Value("${partners.notifications.internal-path}") String internalPath,
                              @Value("${partners.students.url}") String studentsUrl,
                              @Value("${partners.students.dossier-path}") String dossierPath,
                              @Value("${security.internal-token}") String token) {
        this.notifications = client(notificationsUrl);
        this.students = client(studentsUrl);
        this.token = token;
        this.internalPath = internalPath;
        this.dossierPath = dossierPath;
    }

    private static RestClient client(String url) {
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(1)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(2));
        return RestClient.builder().baseUrl(url).requestFactory(factory).build();
    }

    @Async
    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(ResultsPublished event) {
        event.countByStudent().forEach((student, count) -> send(event, student, count));
    }

    private void send(ResultsPublished event, UUID student, int count) {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("recipientUserId", student.toString());
        body.put("recipientEmail", emailOf(student, event.correlationId()));
        body.put("sourceService", "result-service");
        body.put("eventType", "RESULTS_PUBLISHED");
        body.put("title", "Résultats publiés");
        body.put("message", message(event, count));
        body.put("channel", "IN_APP");
        try {
            notifications.post().uri(internalPath)
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", correlation(event.correlationId()))
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
        } catch (RestClientException e) {
            log.warn("Notification RESULTS_PUBLISHED non envoyée (best effort), correlationId={}", event.correlationId());
        }
    }

    static String message(ResultsPublished event, int count) {
        String ue = count > 1 ? count + " UE publiées" : "1 UE publiée";
        return "Vos résultats du semestre " + event.semester() + " (" + event.academicYear()
                + ") sont disponibles : " + ue + ". Consultez-les dans « Mes résultats ».";
    }

    private String emailOf(UUID student, String correlationId) {
        try {
            Map<String, Object> dossier = students.get().uri(dossierPath, student)
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", correlation(correlationId))
                    .retrieve().body(new ParameterizedTypeReference<Map<String, Object>>() { });
            Object email = dossier == null ? null : dossier.get("email");
            return email instanceof String s ? s : "";
        } catch (RestClientException e) {
            log.info("Adresse e-mail de l'étudiant indisponible, notification sans e-mail, correlationId={}", correlationId);
            return "";
        }
    }

    private static String correlation(String id) { return id == null ? "" : id; }
}
