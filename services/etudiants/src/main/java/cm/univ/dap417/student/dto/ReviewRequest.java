package cm.univ.dap417.student.dto;

import cm.univ.dap417.student.domain.ComplianceStatus;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

public record ReviewRequest(
        @NotNull(message = "Le statut de conformité est obligatoire.") ComplianceStatus status,
        @Size(max = 1000, message = "Le motif ne doit pas dépasser 1 000 caractères.") String reason) { }
