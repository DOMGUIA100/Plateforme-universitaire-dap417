package cm.univ.paiements.dto;

public record PaymentInfoResponse(
        String paymentRef,
        String status
) {
}