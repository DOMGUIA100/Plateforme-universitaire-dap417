package cm.univ.paiements.dto;

import cm.univ.paiements.domain.FinancialAlert;

import java.time.Instant;
import java.util.UUID;

/** Contrat : schéma {@code FinancialAlert}. */
public record FinancialAlertResponse(UUID id, String type, UUID paymentId, String paymentRef, UUID enrollmentId,
                                     long amount, String message, boolean resolved, Instant createdAt) {
    public static FinancialAlertResponse from(FinancialAlert a) {
        return new FinancialAlertResponse(a.getId(), a.getType(), a.getPaymentId(), a.getPaymentRef(),
                a.getEnrollmentId(), a.getAmount(), a.getMessage(), a.isResolved(), a.getCreatedAt());
    }
}
