package cm.univ.dap417.notification.dto;

import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.List;

/** Amélioration 23 : événements facultatifs pour lesquels l'utilisateur veut un e-mail (les autres : application seulement). */
public record EmailPreferencesRequest(
        @NotNull(message = "La liste des e-mails choisis est obligatoire.")
        @Size(max = 20, message = "Trop d'événements.") List<String> emailEvents) { }
