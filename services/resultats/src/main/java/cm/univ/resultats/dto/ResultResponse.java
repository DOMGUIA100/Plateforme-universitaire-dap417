
package cm.univ.resultats.dto;

import cm.univ.resultats.entity.Result;
import cm.univ.resultats.enums.ResultStatus;

import java.math.BigDecimal;
import java.time.LocalDateTime;
import java.util.UUID;

public record ResultResponse(
        Long id,
        UUID studentUserId,
        String matricule,
        String academicYear,
        Short semester,
        String courseCode,
        String courseTitle,
        Short credits,
        BigDecimal score,
        ResultStatus status,
        UUID validatedBy,
        LocalDateTime validatedAt,
        LocalDateTime createdAt
) {

    public static ResultResponse fromEntity(Result result) {
        return new ResultResponse(
                result.getId(),
                result.getStudentUserId(),
                result.getMatricule(),
                result.getAcademicYear(),
                result.getSemester(),
                result.getCourseCode(),
                result.getCourseTitle(),
                result.getCredits(),
                result.getScore(),
                result.getStatus(),
                result.getValidatedBy(),
                result.getValidatedAt(),
                result.getCreatedAt()
        );
    }
}
