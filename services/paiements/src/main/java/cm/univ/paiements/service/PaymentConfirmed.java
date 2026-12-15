package cm.univ.paiements.service;

import java.util.UUID;

/** Paiement confirmé, à signaler au service Inscriptions après validation de la transaction. */
public record PaymentConfirmed(UUID enrollmentId, String paymentRef, String correlationId) { }
