package cm.univ.dap417.enrollment.dto;

import cm.univ.dap417.enrollment.domain.EnrollmentType;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import java.util.UUID;

public record EnrollmentSubmitRequest(
        @NotNull(message = "La formation est obligatoire.") UUID formationId,
        @NotBlank(message = "L'année académique est obligatoire.")
        @Pattern(regexp = "^20[0-9]{2}-20[0-9]{2}$", message = "Le format attendu est AAAA-AAAA.") String academicYear,
        @NotNull(message = "Le type d'inscription est obligatoire.") EnrollmentType type) { }
