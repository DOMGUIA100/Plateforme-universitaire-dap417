package cm.univ.dap417.enrollment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

/** Message libre de l'agent à l'étudiant (amélioration 19). */
public record StudentMessageRequest(
        @NotBlank(message = "Le message est obligatoire.")
        @Size(max = 1000, message = "Le message ne doit pas dépasser 1 000 caractères.") String message) { }
