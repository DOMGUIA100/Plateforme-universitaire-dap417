package cm.univ.dap417.enrollment.client;

import cm.univ.dap417.enrollment.common.ApiException;
import cm.univ.dap417.enrollment.dto.DossierSummary;
import org.springframework.beans.factory.annotation.Value; import org.springframework.stereotype.Component;
import org.springframework.web.client.*;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import java.net.http.HttpClient;
import java.time.Duration;
import java.util.UUID;

@Component
public class StudentClient {
    private final RestClient client; private final String internalToken; private final String dossierPath;
    public StudentClient(@Value("${partners.students.url:http://localhost:8082}") String url,
                         @Value("${security.internal-token:dev-internal-token-change-me-32chars}") String token,
                         @Value("${partners.students.dossier-path:/api/students/internal/{userId}/dossier-summary}") String dossierPath){HttpClient hc=HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(3)).build();JdkClientHttpRequestFactory rf=new JdkClientHttpRequestFactory(hc);rf.setReadTimeout(Duration.ofSeconds(3));client=RestClient.builder().baseUrl(url).requestFactory(rf).build();internalToken=token;this.dossierPath=dossierPath;}
    public DossierSummary getDossierSummary(UUID userId,String correlationId){
        try{return client.get().uri(dossierPath,userId)
                .header("X-Internal-Service-Token",internalToken).header("X-Correlation-Id",correlationId==null?"":correlationId)
                .retrieve().body(DossierSummary.class);}
        catch(HttpClientErrorException.NotFound ex){throw ApiException.unprocessable("STUDENT_PROFILE_REQUIRED","L'étudiant doit créer son profil avant de soumettre une inscription.");}
        catch(RestClientException ex){throw ApiException.unavailable("Le service Étudiants est momentanément indisponible. Réessayez plus tard.");}
    }
}
