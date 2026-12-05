package cm.univ.dap417.student.dto;
import cm.univ.dap417.student.domain.ComplianceStatus;
import jakarta.validation.constraints.NotNull; import jakarta.validation.constraints.Size;
public record ReviewRequest(@NotNull ComplianceStatus status, @Size(max=1000) String reason) {}
