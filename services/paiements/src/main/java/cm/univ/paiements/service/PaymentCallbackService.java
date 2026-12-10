
package cm.univ.paiements.service;

import cm.univ.paiements.dto.PaymentCallbackRequest;
import cm.univ.paiements.entity.Payment;
import cm.univ.paiements.entity.PaymentCallback;
import cm.univ.paiements.entity.PaymentStatus;
import cm.univ.paiements.exception.InvalidCallbackSignatureException;
import cm.univ.paiements.exception.PaymentNotFoundException;
import cm.univ.paiements.repository.PaymentCallbackRepository;
import cm.univ.paiements.repository.PaymentRepository;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Locale;

@Service
@Transactional
public class PaymentCallbackService {

    private final PaymentCallbackRepository callbackRepository;
    private final PaymentRepository paymentRepository;
    private final CallbackSignatureService signatureService;
    private final ObjectMapper objectMapper;

    public PaymentCallbackService(
            PaymentCallbackRepository callbackRepository,
            PaymentRepository paymentRepository,
            CallbackSignatureService signatureService,
            ObjectMapper objectMapper) {

        this.callbackRepository = callbackRepository;
        this.paymentRepository = paymentRepository;
        this.signatureService = signatureService;
        this.objectMapper = objectMapper;
    }

    /**
     * Vérifie et traite un callback signé de l'opérateur.
     */
    public void processCallback(String rawPayload, String signature) {

        // 1. Vérifier la signature avant de faire confiance au contenu.
        if (!signatureService.verifySignature(rawPayload, signature)) {
            throw new InvalidCallbackSignatureException(
                    "La signature du callback est invalide."
            );
        }

        // 2. Lire et valider le JSON.
        PaymentCallbackRequest request;

        try {
            request = objectMapper.readValue(
                    rawPayload,
                    PaymentCallbackRequest.class
            );
        } catch (JsonProcessingException exception) {
            throw new IllegalArgumentException(
                    "Le format JSON du callback est invalide.",
                    exception
            );
        }

        if (request.paymentRef() == null
                || request.paymentRef().isBlank()
                || request.paymentRef().length() > 50
                || request.status() == null
                || request.status().isBlank()
                || request.status().length() > 100
                || (request.operatorTxId() != null
                    && request.operatorTxId().length() > 100)) {

            throw new IllegalArgumentException(
                    "Les données du callback sont invalides."
            );
        }

        // 3. Normaliser le statut reçu.
        String rawStatus = request.status().trim()
                .toUpperCase(Locale.ROOT);

        PaymentStatus newStatus;

        switch (rawStatus) {
            case "ACCEPTED" -> newStatus = PaymentStatus.CONFIRME;
            case "DECLINED" -> newStatus = PaymentStatus.ECHOUE;
            default -> throw new IllegalArgumentException(
                    "Statut opérateur non reconnu : " + rawStatus
            );
        }

        // 4. Verrouiller le paiement pendant le traitement.
        Payment payment = paymentRepository
                .findByPaymentRefForUpdate(request.paymentRef())
                .orElseThrow(() -> new PaymentNotFoundException(
                        "Paiement introuvable : " + request.paymentRef()
                ));

        // 5. Préparer l'historique du callback.
        PaymentCallback callback = new PaymentCallback();
        callback.setPaymentRef(request.paymentRef());
        callback.setRawStatus(rawStatus);
        callback.setSignatureValid(true);

        // 6. Ne jamais modifier un paiement déjà définitif.
        if (payment.getStatus() != PaymentStatus.EN_ATTENTE) {

            callback.setIgnoredBecauseFinal(true);
            callbackRepository.save(callback);

            return;
        }

        // 7. Enregistrer le callback et modifier le paiement.
        callback.setIgnoredBecauseFinal(false);
        callbackRepository.save(callback);

        payment.setStatus(newStatus);
        payment.setOperatorTxId(request.operatorTxId());

        // L'entité est gérée par JPA : la modification sera persistée
        // à la validation de la transaction.
    }

    /**
     * Conserve la possibilité d'enregistrer un callback manuellement.
     */
    public PaymentCallback save(PaymentCallback callback) {
        return callbackRepository.save(callback);
    }

    /**
     * Consulte l'historique des callbacks d'un paiement.
     */
    @Transactional(readOnly = true)
    public List<PaymentCallback> findByPaymentRef(String paymentRef) {
        return callbackRepository
                .findByPaymentRefOrderByReceivedAtDesc(paymentRef);
    }
}
