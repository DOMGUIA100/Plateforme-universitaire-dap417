package cm.univ.dap417.auth.api;

import cm.univ.dap417.auth.user.Role;
import cm.univ.dap417.auth.user.UserAccount;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.Instant;
import java.util.UUID;

/** Objets échangés, conformes aux schémas Auth du contrat (docs/api/openapi.yaml). Messages en français (écart M2-8). */
public final class Dtos {

    private Dtos() {
    }

    private static String trim(String value) {
        return value == null ? null : value.trim();
    }

    public record RegisterRequest(
            @NotBlank(message = "L'adresse e-mail est obligatoire.")
            @Email(regexp = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message = "L'adresse e-mail n'est pas valide.")
            @Size(max = 255, message = "L'adresse e-mail est trop longue (255 caractères au plus).")
            String email,

            @NotBlank(message = "Le mot de passe est obligatoire.")
            @Size(min = 8, max = 72, message = "Le mot de passe doit contenir entre 8 et 72 caractères.")
            String password,

            @NotBlank(message = "Le prénom est obligatoire.")
            @Size(max = 100, message = "Le prénom est trop long (100 caractères au plus).")
            String firstName,

            @NotBlank(message = "Le nom est obligatoire.")
            @Size(max = 100, message = "Le nom est trop long (100 caractères au plus).")
            String lastName) {

        /** Espaces autour des champs retirés avant la validation (copier-coller) ; le mot de passe est gardé tel quel. */
        public RegisterRequest {
            email = trim(email);
            firstName = trim(firstName);
            lastName = trim(lastName);
        }

        /** Le mot de passe n'apparaît jamais dans les journaux. */
        @Override
        public String toString() {
            return "RegisterRequest[email=" + email + "]";
        }
    }

    public record LoginRequest(
            @NotBlank(message = "L'adresse e-mail est obligatoire.") String email,
            @NotBlank(message = "Le mot de passe est obligatoire.") String password) {

        public LoginRequest {
            email = trim(email);
        }

        @Override
        public String toString() {
            return "LoginRequest[email=" + email + "]";
        }
    }

    public record AuthResponse(String accessToken, String tokenType, long expiresIn, Role role, UUID userId) {
    }

    public record UserResponse(UUID id, String email, String firstName, String lastName, Role role,
                               boolean enabled, Instant createdAt) {
        public static UserResponse of(UserAccount user) {
            return new UserResponse(user.getId(), user.getEmail(), user.getFirstName(), user.getLastName(),
                    user.getRole(), user.isEnabled(), user.getCreatedAt());
        }
    }

    public record ChangePasswordRequest(
            @NotBlank(message = "Le mot de passe actuel est obligatoire.") String currentPassword,
            @NotBlank(message = "Le nouveau mot de passe est obligatoire.")
            @Size(min = 8, max = 72, message = "Le mot de passe doit contenir entre 8 et 72 caractères.")
            String newPassword) {

        @Override
        public String toString() {
            return "ChangePasswordRequest[]";
        }
    }

    public record ForgotPasswordRequest(
            @NotBlank(message = "L'adresse e-mail est obligatoire.")
            @Email(regexp = "^[^@\\s]+@[^@\\s]+\\.[^@\\s]+$", message = "L'adresse e-mail n'est pas valide.")
            String email) {

        public ForgotPasswordRequest {
            email = trim(email);
        }
    }

    public record ResetPasswordRequest(
            @NotBlank(message = "Le lien de réinitialisation est incomplet.") String token,
            @NotBlank(message = "Le nouveau mot de passe est obligatoire.")
            @Size(min = 8, max = 72, message = "Le mot de passe doit contenir entre 8 et 72 caractères.")
            String newPassword) {

        @Override
        public String toString() {
            return "ResetPasswordRequest[]";
        }
    }

    public record RoleChangeRequest(@NotNull(message = "Le rôle est obligatoire.") Role role) {
    }
}
