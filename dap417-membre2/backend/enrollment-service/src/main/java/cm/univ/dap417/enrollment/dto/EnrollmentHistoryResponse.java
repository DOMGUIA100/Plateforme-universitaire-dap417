package cm.univ.dap417.enrollment.dto;
import cm.univ.dap417.enrollment.domain.EnrollmentHistory; import java.time.LocalDateTime; import java.util.UUID;
public record EnrollmentHistoryResponse(UUID id,UUID enrollmentId,String fromStatus,String toStatus,UUID actorUserId,String comment,String correlationId,LocalDateTime createdAt){
 public static EnrollmentHistoryResponse from(EnrollmentHistory h){return new EnrollmentHistoryResponse(h.getId(),h.getEnrollmentId(),h.getFromStatus(),h.getToStatus(),h.getActorUserId(),h.getComment(),h.getCorrelationId(),h.getCreatedAt());}
}
