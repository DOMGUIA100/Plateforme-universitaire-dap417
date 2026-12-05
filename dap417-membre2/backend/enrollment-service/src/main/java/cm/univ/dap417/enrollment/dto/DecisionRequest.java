package cm.univ.dap417.enrollment.dto;
import jakarta.validation.constraints.NotBlank; import jakarta.validation.constraints.Size;
public record DecisionRequest(@NotBlank String decision,@Size(max=1000) String reason){}
