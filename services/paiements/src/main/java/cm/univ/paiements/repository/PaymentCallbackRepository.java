package cm.univ.paiements.repository;

import cm.univ.paiements.domain.PaymentCallback;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface PaymentCallbackRepository extends JpaRepository<PaymentCallback, UUID> {
    /** Événement déjà reçu et traité (appliqué ou ignoré parce que le paiement était final). */
    boolean existsByEventIdAndOutcomeNot(String eventId, PaymentCallback.Outcome outcome);

    List<PaymentCallback> findByPaymentRefOrderByReceivedAtAsc(String paymentRef);
}
