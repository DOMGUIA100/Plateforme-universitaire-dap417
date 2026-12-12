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
 * Jamais sans adresse.
 */
@Component
public class EmailPolicy {
    private final Set<EventType> keyEvents;

    public EmailPolicy(@Value("${notifications.email-events:}") List<String> keyEvents) {
        EnumSet<EventType> events = EnumSet.noneOf(EventType.class);
        for (String event : keyEvents) {
            if (event != null && !event.isBlank()) events.add(EventType.valueOf(event.strip()));
        }
        this.keyEvents = events;
    }

    public boolean sendsEmail(Channel channel, EventType event, String email) {
        if (email == null || email.isBlank()) return false;
        return channel != Channel.IN_APP || keyEvents.contains(event);
    }
}
