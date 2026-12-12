package cm.univ.dap417.notification.dto;

import cm.univ.dap417.notification.domain.Notification;

import java.time.Instant;
import java.util.UUID;

/** Contrat Notification : ce que voit le destinataire (les détails d'envoi restent internes). */
public record NotificationResponse(UUID id, String eventType, String title, String message, boolean read,
                                   Instant createdAt, Instant readAt) {
    public static NotificationResponse from(Notification n) {
        return new NotificationResponse(n.getId(), n.getEventType().name(), n.getTitle(), n.getMessage(), n.isRead(),
                n.getCreatedAt(), n.getReadAt());
    }
}
