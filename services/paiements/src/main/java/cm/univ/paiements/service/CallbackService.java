package cm.univ.paiements.service;

import cm.univ.paiements.common.ApiException;
import cm.univ.paiements.domain.Payment;
import cm.univ.paiements.domain.PaymentCallback;
import cm.univ.paiements.domain.PaymentStatus;
import cm.univ.paiements.dto.PaymentCallbackRequest;
import cm.univ.paiements.repository.PaymentCallbackRepository;
import cm.univ.paiements.repository.PaymentRepository;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;

/**
 * Rappel de l'opérateur (route publique) : signature et fraîcheur vérifiées avant de lire le contenu, puis
 * le paiement est verrouillé. Un événement déjà reçu ou un paiement déjà final ne change rien (scénario 2),
 * mais chaque rappel est tracé.
 */
@Service
public class CallbackService {
    private final CallbackSignature signature;
    private final PaymentRepository payments;
    private final PaymentCallbackRepository callbacks;
    private final PaymentService paymentService;
    private final ObjectMapper mapper;

    public CallbackService(CallbackSignature signature, PaymentRepository payments, PaymentCallbackRepository callbacks,
                           PaymentService paymentService, ObjectMapper mapper) {
        this.signature = signature;
        this.payments = payments;
        this.callbacks = callbacks;
        this.paymentService = paymentService;
        this.mapper = mapper;
    }

    @Transactional
    public PaymentCallback.Outcome handle(String timestamp, String receivedSignature, String rawBody) {
        if (!signature.isValid(timestamp, receivedSignature, rawBody, Instant.now())) {
            throw new ApiException(HttpStatus.UNAUTHORIZED, "INVALID_SIGNATURE", "Signature du rappel invalide.");
        }
        PaymentCallbackRequest request = parse(rawBody);
        Payment payment = payments.findByPaymentRefForUpdate(request.paymentRef())
                .orElseThrow(() -> ApiException.notFound("Paiement introuvable : " + request.paymentRef() + "."));

        PaymentCallback.Outcome outcome;
        if (callbacks.existsByEventIdAndOutcomeNot(request.eventId(), PaymentCallback.Outcome.DOUBLON)) {
            outcome = PaymentCallback.Outcome.DOUBLON;
        } else if (payment.getStatus().isFinal()) {
            outcome = PaymentCallback.Outcome.DEJA_FINAL;
        } else {
            payment.settle("SUCCES".equals(request.status()) ? PaymentStatus.CONFIRME : PaymentStatus.ECHOUE);
            payments.save(payment);
            paymentService.notifyStudent(payment);
            outcome = PaymentCallback.Outcome.APPLIQUE;
        }
        callbacks.save(new PaymentCallback(request.eventId(), request.paymentRef(), request.status(), outcome));
        return outcome;
    }

    private PaymentCallbackRequest parse(String rawBody) {
        PaymentCallbackRequest request;
        try {
            request = mapper.readValue(rawBody, PaymentCallbackRequest.class);
        } catch (JsonProcessingException e) {
            throw ApiException.unprocessable("VALIDATION_ERROR", "Le corps du rappel est illisible.");
        }
        if (request == null || blankOrLonger(request.eventId(), 100) || blankOrLonger(request.paymentRef(), 30)
                || !("SUCCES".equals(request.status()) || "ECHEC".equals(request.status()))) {
            throw ApiException.unprocessable("VALIDATION_ERROR",
                    "Rappel incomplet : eventId, paymentRef et status (SUCCES ou ECHEC) sont obligatoires.");
        }
        return request;
    }

    private static boolean blankOrLonger(String value, int max) {
        return value == null || value.isBlank() || value.length() > max;
    }
}
