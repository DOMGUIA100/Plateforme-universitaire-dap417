package cm.univ.dap417.student.service;

import java.util.UUID;

/** Publié après la vérification d'une pièce ; transmis au service Inscriptions après le commit. */
public record DocumentReviewed(UUID studentUserId, String docType, String status, String reason,
                               UUID reviewedBy, String correlationId) { }
