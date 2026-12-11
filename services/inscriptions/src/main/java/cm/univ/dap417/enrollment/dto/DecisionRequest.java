package cm.univ.dap417.enrollment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record DecisionRequest(
        @NotBlank(message = "La décision est obligatoire.") String decision,
        @Size(max = 1000, message = "Le motif ne doit pas dépasser 1 000 caractères.") String reason) { }
