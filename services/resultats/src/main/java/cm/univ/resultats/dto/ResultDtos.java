package cm.univ.resultats.dto;

import cm.univ.resultats.domain.Result;
import cm.univ.resultats.domain.ResultStatus;
import cm.univ.resultats.domain.Semester;
import jakarta.validation.constraints.*;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

/** Corps et réponses du contrat (schémas ResultDraftRequest, Result, ResultImportReport, ResultPublication*). */
public final class ResultDtos {
    public static final String ACADEMIC_YEAR_PATTERN = "^20[0-9]{2}-20[0-9]{2}$";
    public static final String ACADEMIC_YEAR_MESSAGE = "L'année universitaire doit avoir la forme 2026-2027.";

    private ResultDtos() { }

    public record ResultDraftRequest(
            @NotNull(message = "L'étudiant est obligatoire.") UUID studentUserId,
            @NotNull(message = "L'année universitaire est obligatoire.")
            @Pattern(regexp = ACADEMIC_YEAR_PATTERN, message = ACADEMIC_YEAR_MESSAGE) String academicYear,
            @NotNull(message = "Le semestre est obligatoire (S1 ou S2).") Semester semester,
            @NotBlank(message = "Le code de l'UE est obligatoire.")
            @Size(max = 20, message = "Le code de l'UE ne dépasse pas 20 caractères.") String ueCode,
            @NotBlank(message = "L'intitulé de l'UE est obligatoire.")
            @Size(max = 200, message = "L'intitulé de l'UE ne dépasse pas 200 caractères.") String ueTitle,
            @NotNull(message = "Le nombre de crédits est obligatoire.")
            @Min(value = 1, message = "Les crédits sont compris entre 1 et 30.")
            @Max(value = 30, message = "Les crédits sont compris entre 1 et 30.") Integer credits,
            @NotNull(message = "La note est obligatoire.")
            @DecimalMin(value = "0", message = "La note doit être comprise entre 0 et 20.")
            @DecimalMax(value = "20", message = "La note doit être comprise entre 0 et 20.")
            @Digits(integer = 2, fraction = 2, message = "La note a au plus deux décimales.") BigDecimal grade) { }

    public record ResultResponse(UUID id, UUID studentUserId, String academicYear, Semester semester, String ueCode,
                                 String ueTitle, int credits, BigDecimal grade, ResultStatus status,
                                 Instant publishedAt) {
        public static ResultResponse of(Result r) {
            return new ResultResponse(r.getId(), r.getStudentUserId(), r.getAcademicYear(), r.getSemester(),
                    r.getUeCode(), r.getUeTitle(), r.getCredits(), r.getGrade().stripTrailingZeros(), r.getStatus(),
                    r.getPublishedAt());
        }
    }

    public record ImportError(int line, String message) { }

    public record ResultImportReport(int imported, int rejected, List<ImportError> errors) { }

    public record ResultPublicationRequest(
            @NotNull(message = "L'année universitaire est obligatoire.")
            @Pattern(regexp = ACADEMIC_YEAR_PATTERN, message = ACADEMIC_YEAR_MESSAGE) String academicYear,
            @NotNull(message = "Le semestre est obligatoire (S1 ou S2).") Semester semester,
            @Size(max = 100, message = "Au plus 100 UE par publication.")
            List<@NotBlank(message = "Un code d'UE est vide.")
                 @Size(max = 20, message = "Le code de l'UE ne dépasse pas 20 caractères.") String> ueCodes) { }

    public record ResultPublicationReport(int published, String academicYear, Semester semester) { }
}
