package cm.univ.dap417.enrollment.dto;
import cm.univ.dap417.enrollment.domain.EnrollmentType; import jakarta.validation.constraints.NotBlank; import jakarta.validation.constraints.NotNull; import jakarta.validation.constraints.Pattern; import java.util.UUID;
public record EnrollmentSubmitRequest(@NotNull UUID formationId,@NotBlank @Pattern(regexp="^20[0-9]{2}-20[0-9]{2}$",message="Format attendu : AAAA-AAAA") String academicYear,@NotNull EnrollmentType type){}
