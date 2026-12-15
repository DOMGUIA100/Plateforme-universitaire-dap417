package cm.univ.dap417.notification.service;

import cm.univ.dap417.notification.domain.Channel;
import cm.univ.dap417.notification.domain.EventType;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.EnumSet;
import java.util.List;
import java.util.Set;

/**
 * Quand envoyer un e-mail (amélioration 17) : si l'appelant le demande (EMAIL, IN_APP_AND_EMAIL), ou pour les
 * événements importants (dossier incomplet, décision, message de l'agent, paiement, résultats), même en IN_APP.
 * Jamais sans adresse. Amélioration 23 : pour les événements facultatifs, le choix de l'utilisateur prime.
 */
@Component
public class EmailPolicy {
    private final Set<EventType> keyEvents;
    private final cm.univ.dap417.notification.repository.EmailPreferenceRepository preferences;

    public EmailPolicy(@Value("${notifications.email-events:}") List<String> keyEvents,
                       cm.univ.dap417.notification.repository.EmailPreferenceRepository preferences) {
        this.preferences = preferences;
        EnumSet<EventType> events = EnumSet.noneOf(EventType.class);
        for (String event : keyEvents) {
            if (event != null && !event.isBlank()) events.add(EventType.valueOf(event.strip()));
        }
        this.keyEvents = events;
    }

    public boolean sendsEmail(Channel channel, EventType event, String email, java.util.UUID userId) {
        if (email == null || email.isBlank()) return false;
        // Amélioration 23 : pour un événement facultatif, le choix enregistré de l'utilisateur l'emporte.
        if (userId != null && EmailPreferenceService.CHOOSABLE.contains(event)) {
            var saved = preferences.findById(userId);
            if (saved.isPresent()) return saved.get().getEmailEvents().contains(event);
        }
        return channel != Channel.IN_APP || keyEvents.contains(event);
    }

    /** Événement envoyé par e-mail par défaut (réglage du service). */
    public boolean isKeyEvent(EventType event) {
        return keyEvents.contains(event);
    }
}
