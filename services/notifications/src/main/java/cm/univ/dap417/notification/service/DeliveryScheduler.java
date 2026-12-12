package cm.univ.dap417.notification.service;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.scheduling.annotation.Async;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Déclencheurs de la file de reprise : premier essai juste après l'enregistrement (sans faire attendre l'appelant),
 * puis relecture périodique. Désactivable (NOTIFICATION_DISPATCH_ENABLED=false), par exemple dans les tests.
 */
@Component
@ConditionalOnProperty(name = "notifications.dispatch.enabled", havingValue = "true", matchIfMissing = true)
public class DeliveryScheduler {
    private final DeliveryService delivery;

    public DeliveryScheduler(DeliveryService delivery) { this.delivery = delivery; }

    @Async
    @TransactionalEventListener
    public void firstAttempt(NotificationAccepted event) { delivery.deliver(event.id()); }

    @Scheduled(fixedDelayString = "${notifications.dispatch.interval:PT1M}",
               initialDelayString = "${notifications.dispatch.interval:PT1M}")
    public void retryDue() { delivery.dispatchDue(); }
}
