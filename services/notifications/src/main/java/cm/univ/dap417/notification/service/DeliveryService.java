package cm.univ.dap417.notification.service;

import cm.univ.dap417.notification.domain.DeliveryStatus;
import cm.univ.dap417.notification.repository.NotificationRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Duration;
import java.time.Instant;
import java.util.UUID;

/**
 * File de reprise des e-mails (scénario 5) : chaque notification A_ENVOYER est essayée, puis réessayée toutes les
 * {@code interval} en cas d'échec, {@code max-attempts} fois au plus avant de passer à ECHEC.
 * L'envoi SMTP se fait hors transaction ; un bail empêche deux envois simultanés du même e-mail.
 */
@Service
public class DeliveryService {
    private static final Logger log = LoggerFactory.getLogger(DeliveryService.class);
    /** Durée du bail d'un essai : au-delà, une notification restée réservée (arrêt brutal) est reprise. */
    static final Duration LEASE = Duration.ofMinutes(5);

    private final NotificationRepository notifications;
    private final NotificationMailer mailer;
    private final TransactionTemplate tx;
    private final Duration interval;
    private final int maxAttempts;
    private final int batchSize;

    public DeliveryService(NotificationRepository notifications, NotificationMailer mailer,
                           PlatformTransactionManager transactions,
                           @Value("${notifications.dispatch.interval:PT1M}") Duration interval,
                           @Value("${notifications.dispatch.max-attempts:5}") int maxAttempts,
                           @Value("${notifications.dispatch.batch-size:50}") int batchSize) {
        this.notifications = notifications;
        this.mailer = mailer;
        this.tx = new TransactionTemplate(transactions);
        this.interval = interval;
        this.maxAttempts = maxAttempts;
        this.batchSize = batchSize;
    }

    /** Essaie toutes les notifications dues ; renvoie le nombre d'e-mails envoyés. */
    public int dispatchDue() {
        var due = notifications.findDueIds(DeliveryStatus.A_ENVOYER, Instant.now(), PageRequest.of(0, batchSize));
        int sent = 0;
        for (UUID id : due) {
            if (deliver(id)) sent++;
        }
        return sent;
    }

    /** Un essai d'envoi ; {@code false} si la notification n'était pas due, déjà prise, ou si l'envoi a échoué. */
    public boolean deliver(UUID id) {
        Instant now = Instant.now();
        Integer claimed = tx.execute(s -> notifications.claim(id, DeliveryStatus.A_ENVOYER, now, now.plus(LEASE)));
        if (claimed == null || claimed != 1) return false;
        var notification = notifications.findById(id).orElse(null);
        if (notification == null) return false;
        String previous = MDC.get("correlationId");
        if (notification.getCorrelationId() != null) MDC.put("correlationId", notification.getCorrelationId());
        try {
            mailer.send(notification);
            tx.executeWithoutResult(s -> notifications.findById(id).ifPresent(n -> n.markSent(Instant.now())));
            log.info("E-mail envoyé pour la notification {} ({})", id, notification.getEventType());
            return true;
        } catch (RuntimeException e) {
            String reason = e.getClass().getSimpleName() + " : " + e.getMessage();
            tx.executeWithoutResult(s -> notifications.findById(id)
                    .ifPresent(n -> n.markFailed(reason, Instant.now().plus(interval), maxAttempts)));
            log.warn("Envoi de l'e-mail de la notification {} impossible (essai suivant dans {}) : {}", id, interval, reason);
            return false;
        } finally {
            if (previous == null) MDC.remove("correlationId"); else MDC.put("correlationId", previous);
        }
    }
}
