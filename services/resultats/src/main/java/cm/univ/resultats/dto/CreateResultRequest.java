
package cm.univ.resultats.dto;

import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.util.UUID;

public record CreateResultRequest(

        @NotNull(message = "L'identifiant de l'étudiant est obligatoire")
        UUID studentUserId,

        @NotBlank(message = "Le matricule est obligatoire")
        @Size(max = 50, message = "Le matricule ne doit pas dépasser 50 caractères")
        String matricule,

        @NotBlank(message = "L'année académique est obligatoire")
        @Pattern(
                regexp = "^[0-9]{4}-[0-9]{4}$",
                message = "L'année académique doit respecter le format 2025-2026"
        )
        String academicYear,

        @NotNull(message = "Le semestre est obligatoire")
        @Min(value = 1, message = "Le semestre doit être 1 ou 2")
        @Max(value = 2, message = "Le semestre doit être 1 ou 2")
        Short semester,

        @NotBlank(message = "Le code de l'UE est obligatoire")
        @Size(max = 30, message = "Le code de l'UE ne doit pas dépasser 30 caractères")
        String courseCode,

        @NotBlank(message = "L'intitulé de l'UE est obligatoire")
        @Size(max = 255, message = "L'intitulé ne doit pas dépasser 255 caractères")
        String courseTitle,

        @NotNull(message = "Le nombre de crédits est obligatoire")
        @Positive(message = "Le nombre de crédits doit être positif")
        @Max(value = 32767, message = "Le nombre de crédits est trop élevé")
        Short credits,

        @NotNull(message = "La note est obligatoire")
        @DecimalMin(value = "0.00", message = "La note minimale est 0")
        @DecimalMax(value = "20.00", message = "La note maximale est 20")
        @Digits(
                integer = 2,
                fraction = 2,
                message = "La note doit avoir au maximum deux décimales"
        )
        BigDecimal score

) {
}
