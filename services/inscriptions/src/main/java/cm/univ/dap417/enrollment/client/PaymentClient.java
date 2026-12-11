package cm.univ.dap417.enrollment.client;

import cm.univ.dap417.enrollment.common.ApiException;
import cm.univ.dap417.enrollment.dto.PaymentInfo;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.stereotype.Component;
import org.springframework.web.client.HttpClientErrorException;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.util.Map;
import java.util.UUID;

@Component
public class PaymentClient {
    private static final Logger log = LoggerFactory.getLogger(PaymentClient.class);
    private final RestClient client;
    private final String demoMode;
    private final String internalToken;
    private final String paymentLookupPath;
    private final String financialAlertPath;

    public PaymentClient(
            @Value("${partners.payments.url:http://localhost:8084}") String url,
            @Value("${partners.payments.demo-mode:}") String demoMode,
            @Value("${security.internal-token:dev-internal-token-change-me-32chars}") String internalToken,
            @Value("${partners.payments.lookup-path:/api/payments/internal/by-enrollment/{enrollmentId}}") String paymentLookupPath,
            @Value("${partners.payments.alert-path:/api/payments/internal/flag-rejected-enrollment}") String financialAlertPath) {
        HttpClient httpClient = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1).connectTimeout(Duration.ofSeconds(1)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(httpClient);
        factory.setReadTimeout(Duration.ofSeconds(1));
        this.client = RestClient.builder().baseUrl(url).requestFactory(factory).build();
        this.demoMode = demoMode;
        this.internalToken = internalToken;
        this.paymentLookupPath = paymentLookupPath;
        this.financialAlertPath = financialAlertPath;
    }

    public boolean flagRejectedEnrollment(UUID enrollmentId, String correlationId) {
        try {
            client.post().uri(financialAlertPath)
                    .header("X-Internal-Service-Token", internalToken)
                    .header("X-Correlation-Id", safeCorrelationId(correlationId))
                    .contentType(MediaType.APPLICATION_JSON)
                    .body(Map.of("enrollmentId", enrollmentId.toString()))
                    .retrieve().toBodilessEntity();
            return true;
        } catch (HttpClientErrorException.NotFound ex) {
            // Aucun paiement associé : aucun signalement n'est nécessaire.
            return true;
        } catch (RestClientException ex) {
            log.warn("Signalement financier non transmis ; il sera retenté. enrollmentId={}, correlationId={}",
                    enrollmentId, correlationId);
            return false;
        }
    }

    public PaymentInfo getPaymentByEnrollment(UUID enrollmentId, String correlationId) {
        try {
            RestClient.RequestHeadersSpec<?> request = client.get().uri(paymentLookupPath, enrollmentId)
                    .header("X-Correlation-Id", safeCorrelationId(correlationId))
                    .header("X-Internal-Service-Token", internalToken);
            if (demoMode != null && !demoMode.isBlank()) {
                request = request.header("X-Demo-Payment-Mode", demoMode);
            }
            return request.retrieve().body(PaymentInfo.class);
        } catch (HttpClientErrorException.NotFound ex) {
            return new PaymentInfo(null, "ABSENT");
        } catch (RestClientException ex) {
            throw ApiException.unavailable(
                    "Le service Paiements ne répond pas. La demande reste dans son état actuel ; réessayez après rétablissement.");
        }
    }

    private String safeCorrelationId(String correlationId) {
        return correlationId == null ? "" : correlationId;
    }
}
