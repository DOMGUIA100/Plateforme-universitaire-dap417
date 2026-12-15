package cm.univ.dap417.notification.service;

import cm.univ.dap417.notification.common.ApiException;
import cm.univ.dap417.notification.common.AppPrincipal;
import cm.univ.dap417.notification.domain.EmailPreference;
import cm.univ.dap417.notification.domain.EventType;
import cm.univ.dap417.notification.dto.EmailPreferencesRequest;
import cm.univ.dap417.notification.dto.EmailPreferencesResponse;
import cm.univ.dap417.notification.repository.EmailPreferenceRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.EnumSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;

/**
 * Amélioration 23 : « Mes préférences ». Les e-mails essentiels (dossier incomplet, décision, paiement refusé,
 * relances) partent toujours ; l'utilisateur choisit pour les autres événements.
 */
@Service
public class EmailPreferenceService {
    /** Toujours envoyés par e-mail : l'étudiant doit agir ou connaître une décision. */
    public static final List<EventType> MANDATORY = List.of(EventType.ENROLLMENT_INCOMPLETE,
            EventType.ENROLLMENT_VALIDATED, EventType.ENROLLMENT_REJECTED, EventType.ENROLLMENT_REMINDER,
            EventType.PAYMENT_FAILED);
    /** Au choix de l'étudiant (défaut : notifications.email-events). */
    public static final List<EventType> CHOOSABLE = List.of(EventType.ENROLLMENT_SUBMITTED,
            EventType.ENROLLMENT_IN_REVIEW, EventType.ENROLLMENT_MESSAGE, EventType.DOCUMENT_REVIEWED,
            EventType.PAYMENT_CONFIRMED, EventType.RESULTS_PUBLISHED);

    private final EmailPreferenceRepository preferences;
    private final EmailPolicy policy;

    public EmailPreferenceService(EmailPreferenceRepository preferences, EmailPolicy policy) {
        this.preferences = preferences;
        this.policy = policy;
    }

    @Transactional(readOnly = true)
    public EmailPreferencesResponse mine(AppPrincipal principal) {
        Optional<EmailPreference> saved = preferences.findById(principal.userId());
        return response(saved.map(EmailPreference::getEmailEvents).orElse(null),
                saved.map(EmailPreference::getUpdatedAt).orElse(null));
    }

    @Transactional
    public EmailPreferencesResponse update(EmailPreferencesRequest request, AppPrincipal principal) {
        Set<EventType> chosen = EnumSet.noneOf(EventType.class);
        for (String value : request.emailEvents()) {
            EventType event;
            try {
                event = EventType.valueOf(value == null ? "" : value.strip());
            } catch (IllegalArgumentException e) {
                throw ApiException.unprocessable("VALIDATION_ERROR", "Type d'événement inconnu : " + value + ".");
            }
            // Les e-mails essentiels ne se règlent pas : on les ignore s'ils sont envoyés.
            if (CHOOSABLE.contains(event)) chosen.add(event);
        }
        Instant now = Instant.now().truncatedTo(ChronoUnit.MICROS);
        EmailPreference preference = preferences.findById(principal.userId())
                .orElseGet(() -> new EmailPreference(principal.userId()));
        preference.setEmailEvents(chosen, now);
        preferences.save(preference);
        return response(chosen, now);
    }

    private EmailPreferencesResponse response(Set<EventType> chosen, Instant updatedAt) {
        List<EmailPreferencesResponse.Item> items = new ArrayList<>();
        for (EventType event : MANDATORY) items.add(new EmailPreferencesResponse.Item(event.name(), true, true));
        for (EventType event : CHOOSABLE) {
            boolean email = chosen != null ? chosen.contains(event) : policy.isKeyEvent(event);
            items.add(new EmailPreferencesResponse.Item(event.name(), email, false));
        }
        return new EmailPreferencesResponse(items, updatedAt);
    }
}
