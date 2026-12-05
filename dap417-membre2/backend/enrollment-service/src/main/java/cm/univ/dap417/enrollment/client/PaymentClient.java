package cm.univ.dap417.enrollment.client;

import cm.univ.dap417.enrollment.common.ApiException; import cm.univ.dap417.enrollment.dto.PaymentInfo;
import org.springframework.beans.factory.annotation.Value; import org.springframework.stereotype.Component;
import org.springframework.web.client.*; import java.util.UUID;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import java.net.http.HttpClient;
import java.time.Duration;

@Component
public class PaymentClient {
    private final RestClient client; private final String demoMode; private final String internalToken;
    public PaymentClient(@Value("${partners.payments.url:http://localhost:8084}") String url,
                         @Value("${partners.payments.demo-mode:}") String demoMode,
                         @Value("${security.internal-token:dev-internal-token-change-me-32chars}") String internalToken){HttpClient hc=HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(3)).build();JdkClientHttpRequestFactory rf=new JdkClientHttpRequestFactory(hc);rf.setReadTimeout(Duration.ofSeconds(3));client=RestClient.builder().baseUrl(url).requestFactory(rf).build();this.demoMode=demoMode;this.internalToken=internalToken;}
    public void flagRejectedEnrollment(UUID enrollmentId,String correlationId){
        try {
            client.post().uri("/api/payments/internal/flag-rejected-enrollment")
                    .header("X-Internal-Service-Token",internalToken)
                    .header("X-Correlation-Id",correlationId==null?"":correlationId)
                    .body(java.util.Map.of("enrollmentId",enrollmentId.toString()))
                    .retrieve().toBodilessEntity();
        } catch (RestClientException ex) {
            // Le rejet est conservé ; le signalement financier est rejouable par l'équipe lors de l'intégration.
            org.slf4j.LoggerFactory.getLogger(PaymentClient.class)
                    .warn("Alerte financière non transmise à payment-service, enrollmentId={}, correlationId={}", enrollmentId, correlationId);
        }
    }

    public PaymentInfo getPaymentByEnrollment(UUID enrollmentId,String correlationId){
        try{
            RestClient.RequestHeadersSpec<?> request=client.get().uri("/api/payments/internal/by-enrollment/{enrollmentId}",enrollmentId)
                    .header("X-Correlation-Id",correlationId==null?"":correlationId)
                    .header("X-Internal-Service-Token",internalToken);
            if(demoMode!=null&&!demoMode.isBlank()) request=request.header("X-Demo-Payment-Mode",demoMode);
            return request.retrieve().body(PaymentInfo.class);
        }catch(HttpClientErrorException.NotFound ex){return new PaymentInfo(null,"ABSENT");}
        catch(RestClientException ex){throw ApiException.unavailable("Le service Paiements ne répond pas. La demande reste à vérifier et pourra être reprise après rétablissement.");}
    }
}
