package cm.univ.dap417.enrollment.dto;

import cm.univ.dap417.enrollment.domain.Formation;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.UUID;

/** Formation ouverte ; closesOn : dernier jour pour s'inscrire (amélioration 22), null sans date limite. */
public record FormationResponse(UUID id, String code, String title, String academicYear, BigDecimal tuitionFee,
                                LocalDate closesOn) {
    public static FormationResponse from(Formation f) {
        return new FormationResponse(f.getId(), f.getCode(), f.getTitle(), f.getAcademicYear(), f.getTuitionFee(),
                f.getClosesOn());
    }
}
