package cm.univ.paiements.dto;

import cm.univ.paiements.domain.Payment;
import cm.univ.paiements.domain.PaymentChannel;
import cm.univ.paiements.domain.PaymentStatus;

import java.time.Instant;
import java.util.UUID;

/** Contrat : schéma {@code Payment}. */
public record PaymentResponse(UUID id, String paymentRef, UUID enrollmentId, UUID studentUserId, long amount,
                              PaymentChannel channel, PaymentStatus status, UUID confirmedBy,
                              Instant createdAt, Instant updatedAt) {
    public static PaymentResponse from(Payment p) {
        return new PaymentResponse(p.getId(), p.getPaymentRef(), p.getEnrollmentId(), p.getStudentUserId(),
                p.getAmount(), p.getChannel(), p.getStatus(), p.getConfirmedBy(), p.getCreatedAt(), p.getUpdatedAt());
    }
}
