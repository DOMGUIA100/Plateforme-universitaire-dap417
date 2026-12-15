package cm.univ.dap417.notification.dto;

import java.time.Instant;
import java.util.List;

/**
 * Amélioration 23 : réglage des e-mails, un élément par type d'événement de l'étudiant.
 * mandatory : e-mail essentiel, toujours envoyé ; email : un e-mail est envoyé pour cet événement.
 */
public record EmailPreferencesResponse(List<Item> items, Instant updatedAt) {
    public record Item(String eventType, boolean email, boolean mandatory) { }
}
