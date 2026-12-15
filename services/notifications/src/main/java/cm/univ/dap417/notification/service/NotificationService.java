package cm.univ.dap417.notification.service;

import cm.univ.dap417.notification.common.ApiException;
import cm.univ.dap417.notification.common.AppPrincipal;
import cm.univ.dap417.notification.domain.Channel;
import cm.univ.dap417.notification.domain.EventType;
import cm.univ.dap417.notification.domain.Notification;
import cm.univ.dap417.notification.dto.NotificationRequest;
import cm.univ.dap417.notification.dto.NotificationResponse;
import cm.univ.dap417.notification.dto.UnreadCountResponse;
import cm.univ.dap417.notification.repository.NotificationRepository;
import org.slf4j.MDC;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.UUID;

@Service
public class NotificationService {
    static final int MAX_PAGE_SIZE = 100;

    private final NotificationRepository notifications;
    private final EmailPolicy emailPolicy;
    private final ApplicationEventPublisher events;

    public NotificationService(NotificationRepository notifications, EmailPolicy emailPolicy,
                               ApplicationEventPublisher events) {
        this.notifications = notifications;
        this.emailPolicy = emailPolicy;
        this.events = events;
    }

    /** POST /internal : enregistre la notification ; l'e-mail éventuel part par la file de reprise. */
    @Transactional
    public UUID accept(NotificationRequest request) {
        EventType event = eventType(request.eventType());
        Channel channel = Channel.valueOf(request.channel());
        String email = request.recipientEmail() == null || request.recipientEmail().isBlank()
                ? null : request.recipientEmail().strip();
        Instant now = Instant.now();
        Notification notification = new Notification(request.recipientUserId(), email, request.sourceService().strip(),
                event, request.title().strip(), request.message().strip(), channel, MDC.get("correlationId"), now);
        boolean withEmail = emailPolicy.sendsEmail(channel, event, email, request.recipientUserId());
        if (withEmail) {
            notification.queueEmail(now);
        } else if (channel == Channel.EMAIL) {
            notification.undeliverable("Adresse e-mail absente : notification « e-mail seulement » non envoyée.");
        } else {
            notification.deliveredInApp(now);
        }
        Notification saved = notifications.save(notification);
        if (withEmail) events.publishEvent(new NotificationAccepted(saved.getId()));
        return saved.getId();
    }

    @Transactional(readOnly = true)
    public Page<NotificationResponse> mine(boolean unreadOnly, int page, int size, AppPrincipal principal) {
        var request = PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "createdAt"));
        var result = unreadOnly
                ? notifications.findByRecipientUserIdAndChannelNotAndReadFalse(principal.userId(), Channel.EMAIL, request)
                : notifications.findByRecipientUserIdAndChannelNot(principal.userId(), Channel.EMAIL, request);
        return result.map(NotificationResponse::from);
    }

    @Transactional(readOnly = true)
    public UnreadCountResponse unreadCount(AppPrincipal principal) {
        return new UnreadCountResponse(
                notifications.countByRecipientUserIdAndChannelNotAndReadFalse(principal.userId(), Channel.EMAIL));
    }

    /** RG3 : seul le destinataire peut marquer sa notification comme lue. Idempotent. */
    @Transactional
    public NotificationResponse markRead(UUID id, AppPrincipal principal) {
        Notification notification = notifications.findById(id)
                .orElseThrow(() -> ApiException.notFound("Cette notification n'existe pas."));
        if (!notification.getRecipientUserId().equals(principal.userId())) {
            throw ApiException.forbidden("Cette notification ne vous est pas adressée.");
        }
        notification.markRead(Instant.now());
        return NotificationResponse.from(notification);
    }

    /** Amélioration 28 : marque toutes les notifications non lues du destinataire. */
    @Transactional
    public UnreadCountResponse markAllRead(AppPrincipal principal) {
        return new UnreadCountResponse(notifications.markAllRead(principal.userId(), Channel.EMAIL,
                Instant.now().truncatedTo(java.time.temporal.ChronoUnit.MICROS)));
    }

    private static EventType eventType(String value) {
        try {
            return EventType.valueOf(value.strip());
        } catch (IllegalArgumentException e) {
            throw ApiException.unprocessable("VALIDATION_ERROR", "Type d'événement inconnu : " + value + ".");
        }
    }
}
