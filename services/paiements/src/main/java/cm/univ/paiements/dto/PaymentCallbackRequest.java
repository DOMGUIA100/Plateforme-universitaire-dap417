package cm.univ.paiements.dto;

/** Corps du rappel de l'opérateur (schéma {@code PaymentCallback}). */
public record PaymentCallbackRequest(String eventId, String paymentRef, String status) { }
