package cm.univ.paiements.service;

import java.util.UUID;

public record PaymentNotificationEvent(
        UUID studentUserId,
        String eventType,
        String title,
        String message,
        String correlationId
) {
}