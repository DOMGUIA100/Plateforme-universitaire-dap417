package cm.univ.dap417.enrollment.dto;

import cm.univ.dap417.enrollment.domain.Enrollment;
import cm.univ.dap417.enrollment.domain.EnrollmentType;
import cm.univ.dap417.enrollment.domain.EnrollmentStatus;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public record EnrollmentResponse(
        UUID id,
        UUID studentUserId,
        String matricule,
        UUID formationId,
        String formationCode,
        String formationTitle,
        String academicYear,
        EnrollmentType type,
        EnrollmentStatus status,
        String paymentRef,
        String rejectionReason,
        UUID decidedBy,
        Instant decidedAt,
        Instant resubmittedAt,
        UUID reviewerId,
        String reviewerName,
        Instant takenAt,
        Instant studentRepliedAt,
        Instant statusChangedAt,
        Instant createdAt,
        Instant updatedAt,
        List<EnrollmentHistoryResponse> history) {

    public static EnrollmentResponse from(Enrollment enrollment) {
        return from(enrollment, List.of());
    }

    public static EnrollmentResponse from(Enrollment enrollment, List<EnrollmentHistoryResponse> history) {
        return new EnrollmentResponse(enrollment.getId(), enrollment.getStudentUserId(), enrollment.getMatricule(),
                enrollment.getFormation().getId(), enrollment.getFormation().getCode(), enrollment.getFormation().getTitle(),
                enrollment.getAcademicYear(), enrollment.getType(), enrollment.getStatus(), enrollment.getPaymentRef(),
                enrollment.getRejectionReason(), enrollment.getDecidedBy(), enrollment.getDecidedAt(), enrollment.getResubmittedAt(),
                enrollment.getReviewerId(), enrollment.getReviewerName(), enrollment.getTakenAt(),
                enrollment.getStudentRepliedAt(), enrollment.getStatusChangedAt(),
                enrollment.getCreatedAt(), enrollment.getUpdatedAt(), history == null ? List.of() : List.copyOf(history));
    }
}
