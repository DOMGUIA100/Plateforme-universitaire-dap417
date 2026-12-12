package cm.univ.dap417.notification.dto;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import java.util.UUID;

/** Contrat NotificationRequest : format déjà utilisé par les clients de notification des autres services. */
public record NotificationRequest(
        @NotNull(message = "Le destinataire est obligatoire.") UUID recipientUserId,
        @Email(message = "L'adresse e-mail n'est pas valide.") @Size(max = 254) String recipientEmail,
        @NotBlank(message = "Le service émetteur est obligatoire.") @Size(max = 50) String sourceService,
        @NotBlank(message = "Le type d'événement est obligatoire.") String eventType,
        @NotBlank(message = "Le titre est obligatoire.") @Size(max = 200, message = "Le titre ne doit pas dépasser 200 caractères.") String title,
        @NotBlank(message = "Le message est obligatoire.") @Size(max = 2000, message = "Le message ne doit pas dépasser 2 000 caractères.") String message,
        @NotBlank(message = "Le canal est obligatoire.")
        @Pattern(regexp = "IN_APP|EMAIL|IN_APP_AND_EMAIL", message = "Canal attendu : IN_APP, EMAIL ou IN_APP_AND_EMAIL.") String channel) { }
