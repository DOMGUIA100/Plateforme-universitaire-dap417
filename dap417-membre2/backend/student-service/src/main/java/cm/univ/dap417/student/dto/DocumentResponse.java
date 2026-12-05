package cm.univ.dap417.student.dto;
import cm.univ.dap417.student.domain.StudentDocument; import cm.univ.dap417.student.domain.ComplianceStatus;
import java.time.LocalDateTime; import java.util.UUID;
public record DocumentResponse(UUID id, String docType, String originalFilename, String mimeType,
                               long sizeBytes, ComplianceStatus complianceStatus, String rejectionReason,
                               UUID verifiedBy, LocalDateTime verifiedAt, LocalDateTime uploadedAt) {
    public static DocumentResponse from(StudentDocument d){return new DocumentResponse(d.getId(),d.getDocType().name(),d.getOriginalFilename(),d.getMimeType(),d.getSizeBytes(),d.getComplianceStatus(),d.getRejectionReason(),d.getVerifiedBy(),d.getVerifiedAt(),d.getUploadedAt());}
}
