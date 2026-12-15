package cm.univ.paiements.service;

/** Ordre transmis à l'opérateur simulé, une fois le paiement enregistré. */
public record PaymentSubmitted(String paymentRef, long amount) { }
