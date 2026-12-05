package cm.univ.dap417.enrollment.dto;
import cm.univ.dap417.enrollment.domain.*; import java.time.LocalDateTime; import java.util.UUID;
public record EnrollmentResponse(UUID id,UUID studentUserId,String matricule,UUID formationId,String formationCode,
 String formationTitle,String academicYear,EnrollmentType type,EnrollmentStatus status,String paymentRef,
 String rejectionReason,UUID decidedBy,LocalDateTime decidedAt,LocalDateTime createdAt,LocalDateTime updatedAt){
 public static EnrollmentResponse from(Enrollment e){return new EnrollmentResponse(e.getId(),e.getStudentUserId(),e.getMatricule(),e.getFormation().getId(),e.getFormation().getCode(),e.getFormation().getTitle(),e.getAcademicYear(),e.getType(),e.getStatus(),e.getPaymentRef(),e.getRejectionReason(),e.getDecidedBy(),e.getDecidedAt(),e.getCreatedAt(),e.getUpdatedAt());}
}
