package cm.univ.dap417.enrollment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.util.UUID;

/** Pièce vérifiée par l'agent, signalée par le service Étudiants (route interne). */
public record DocumentReviewedEvent(
        @NotNull UUID studentUserId,
        @NotBlank String docType,
        @NotBlank String status,
        String reason,
        UUID reviewedBy) { }
