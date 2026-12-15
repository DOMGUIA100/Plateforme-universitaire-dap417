package cm.univ.paiements.dto;

import cm.univ.paiements.domain.Payment;
import cm.univ.paiements.domain.PaymentStatus;

import java.util.UUID;

/** Réponse de la route interne lue par Inscriptions avant la validation (RG1). */
public record PaymentStatusSummary(UUID enrollmentId, String paymentRef, PaymentStatus status) {
    public static PaymentStatusSummary from(Payment p) {
        return new PaymentStatusSummary(p.getEnrollmentId(), p.getPaymentRef(), p.getStatus());
    }
}
