package cm.univ.dap417.student.dto;
import jakarta.validation.constraints.*;
import java.time.LocalDate;
public record ProfileRequest(@NotBlank @Size(max=100) String firstName,
                             @NotBlank @Size(max=100) String lastName,
                             @Past LocalDate birthDate,
                             @Pattern(regexp="^[+0-9() .-]{6,30}$", message="Format de téléphone invalide") String phone,
                             @Size(max=500) String address) {}
