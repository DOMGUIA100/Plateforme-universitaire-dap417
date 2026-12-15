package cm.univ.resultats.service;

import cm.univ.resultats.common.ApiException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.UUID;

/**
 * Vérifie auprès du service Étudiants qu'une note concerne un étudiant qui a un dossier : une note saisie
 * pour un identifiant inconnu ne serait jamais vue par personne. Sans réponse du service, la saisie est
 * refusée (503 explicite) plutôt que d'enregistrer une note non vérifiée.
 */
@Component
public class StudentDirectory {
    private static final Logger log = LoggerFactory.getLogger(StudentDirectory.class);
    private final RestClient client;
    private final String dossierPath;
    private final String token;

    public StudentDirectory(@Value("${partners.students.url}") String url,
                            @Value("${partners.students.dossier-path}") String dossierPath,
                            @Value("${security.internal-token}") String token) {
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(1)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(3));
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
        this.dossierPath = dossierPath;
        this.token = token;
    }

    /** Vrai si l'étudiant a un dossier ; faux s'il est inconnu ; 503 si le service Étudiants ne répond pas. */
    public boolean exists(UUID studentUserId) {
        try {
            client.get().uri(dossierPath, studentUserId)
                    .header("X-Internal-Service-Token", token)
                    .header("X-Correlation-Id", MDC.get("correlationId") == null ? "" : MDC.get("correlationId"))
                    .retrieve().toBodilessEntity();
            return true;
        } catch (HttpClientErrorException.NotFound e) {
            return false;
        } catch (RestClientException e) {
            log.warn("Étudiants injoignable pour vérifier {} : {}", studentUserId, e.getMessage());
            throw ApiException.unavailable("Impossible de vérifier l'étudiant pour le moment (service Étudiants "
                    + "indisponible). Aucune note n'a été enregistrée : réessayez dans quelques minutes.");
        }
    }
}
