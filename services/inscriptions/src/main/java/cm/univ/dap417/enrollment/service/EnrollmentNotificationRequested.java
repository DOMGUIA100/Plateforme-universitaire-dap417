package cm.univ.dap417.enrollment.service;

import java.util.UUID;

public record EnrollmentNotificationRequested(UUID userId, String email, String eventType,
                                              String title, String message, String correlationId) { }
