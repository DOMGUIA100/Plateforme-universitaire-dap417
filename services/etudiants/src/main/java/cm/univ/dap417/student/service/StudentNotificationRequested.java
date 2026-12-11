package cm.univ.dap417.student.service;

import java.util.UUID;

public record StudentNotificationRequested(
        UUID recipientUserId,
        String recipientEmail,
        String eventType,
        String title,
        String message,
        String correlationId) { }
