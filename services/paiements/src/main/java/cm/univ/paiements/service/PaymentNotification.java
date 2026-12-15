package cm.univ.paiements.service;

import java.util.UUID;

/** Notification à envoyer à l'étudiant, publiée dans la transaction et envoyée après validation (RG7). */
public record PaymentNotification(UUID userId, String email, String eventType, String title, String message,
                                  String correlationId) { }
