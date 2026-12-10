package cm.univ.paiements.dto;

import cm.univ.paiements.entity.Payment;

public record PaymentCreationResult(
        Payment payment,
        boolean created
) {
}