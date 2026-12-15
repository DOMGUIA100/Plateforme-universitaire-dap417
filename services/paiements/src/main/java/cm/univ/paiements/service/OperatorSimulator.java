package cm.univ.paiements.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.scheduling.TaskScheduler;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;
import org.springframework.web.client.RestClient;
import org.springframework.web.client.RestClientException;

import java.net.http.HttpClient;
import java.time.Duration;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.UUID;

/**
 * Opérateur de paiement simulé (cahier §7.4). Il reçoit l'ordre, puis rappelle le service par HTTP sur la route
 * publique {@code /api/payments/callback}, avec la signature HMAC qu'enverrait un vrai opérateur.
 * Montants de test : 50001 refus, 50002 lenteur, 50003 panne (503 à la création, rien n'est enregistré),
 * 50004 le même rappel envoyé deux fois (scénario 2) ; tout autre montant est accepté.
 */
@Component
public class OperatorSimulator {
    static final long SUCCESS = 50000;
    static final long REFUSED = 50001;
    static final long SLOW = 50002;
    static final long DOWN = 50003;
    static final long DUPLICATE = 50004;
    private static final Logger log = LoggerFactory.getLogger(OperatorSimulator.class);

    private final TaskScheduler scheduler;
    private final CallbackSignature signature;
    private final ObjectMapper mapper;
    private final RestClient client;
    private final boolean enabled;
    private final String callbackUrl;
    private final Duration delay;
    private final Duration slowDelay;

    public OperatorSimulator(TaskScheduler scheduler, CallbackSignature signature, ObjectMapper mapper,
                             @Value("${payment.operator.enabled:true}") boolean enabled,
                             @Value("${payment.operator.callback-url}") String callbackUrl,
                             @Value("${payment.operator.delay:PT2S}") Duration delay,
                             @Value("${payment.operator.slow-delay:PT8S}") Duration slowDelay) {
        this.scheduler = scheduler;
        this.signature = signature;
        this.mapper = mapper;
        this.enabled = enabled;
        this.callbackUrl = callbackUrl;
        this.delay = delay;
        this.slowDelay = slowDelay;
        HttpClient http = HttpClient.newBuilder().version(HttpClient.Version.HTTP_1_1)
                .connectTimeout(Duration.ofSeconds(2)).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(http);
        factory.setReadTimeout(Duration.ofSeconds(5));
        this.client = RestClient.builder().requestFactory(factory).build();
    }

    /** L'opérateur ne répond pas : le paiement n'est pas créé (503 PAYMENT_PROVIDER_UNAVAILABLE). */
    public boolean isDown(long amount) {
        return amount == DOWN;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void submitted(PaymentSubmitted order) {
        if (!enabled) return;
        String eventId = "evt-" + UUID.randomUUID();
        String status = order.amount() == REFUSED ? "ECHEC" : "SUCCES";
        Instant at = Instant.now().plus(order.amount() == SLOW ? slowDelay : delay);
        scheduler.schedule(() -> send(eventId, order.paymentRef(), status), at);
        if (order.amount() == DUPLICATE) {
            scheduler.schedule(() -> send(eventId, order.paymentRef(), status), at.plusSeconds(1));
        }
    }

    void send(String eventId, String paymentRef, String status) {
        Map<String, String> payload = new LinkedHashMap<>();
        payload.put("eventId", eventId);
        payload.put("paymentRef", paymentRef);
        payload.put("status", status);
        try {
            String body = mapper.writeValueAsString(payload);
            long timestamp = Instant.now().getEpochSecond();
            client.post().uri(callbackUrl)
                    .header("X-Timestamp", Long.toString(timestamp))
                    .header("X-Signature", signature.sign(timestamp, body))
                    .contentType(MediaType.APPLICATION_JSON).body(body).retrieve().toBodilessEntity();
        } catch (JsonProcessingException | RestClientException e) {
            log.warn("Rappel de l'opérateur simulé non délivré pour {} : {}", paymentRef, e.getMessage());
        }
    }
}
