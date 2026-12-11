package cm.univ.dap417.enrollment.service;

import java.util.UUID;

public record PaymentAlertOutboxQueued(UUID outboxId, String financeMessage, String correlationId) { }
