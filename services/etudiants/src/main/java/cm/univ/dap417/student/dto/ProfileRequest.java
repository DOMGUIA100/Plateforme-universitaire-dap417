package cm.univ.dap417.student.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Past;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;
import java.time.LocalDate;

public record ProfileRequest(
        @NotBlank(message = "Le prénom est obligatoire.") @Size(max = 100, message = "Le prénom ne doit pas dépasser 100 caractères.") String firstName,
        @NotBlank(message = "Le nom est obligatoire.") @Size(max = 100, message = "Le nom ne doit pas dépasser 100 caractères.") String lastName,
        @Past(message = "La date de naissance doit être dans le passé.") LocalDate birthDate,
        @Pattern(regexp = "^[+0-9() .-]{6,30}$", message = "Le format du téléphone est invalide.") String phone,
        @Size(max = 500, message = "L'adresse ne doit pas dépasser 500 caractères.") String address) { }
