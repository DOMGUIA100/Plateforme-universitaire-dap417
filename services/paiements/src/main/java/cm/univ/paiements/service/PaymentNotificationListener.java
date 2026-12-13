
package cm.univ.paiements.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class PaymentNotificationListener {

    private static final Logger log =
            LoggerFactory.getLogger(PaymentNotificationListener.class);

    private final PaymentNotificationClient notificationClient;

    public PaymentNotificationListener(
            PaymentNotificationClient notificationClient) {
        this.notificationClient = notificationClient;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void handle(PaymentNotificationEvent event) {

        if (event == null) {
            log.warn("Événement de notification absent.");
            return;
        }

        try {
            notificationClient.notifyStudent(
                    event.studentUserId(),
                    event.eventType(),
                    event.title(),
                    event.message(),
                    event.correlationId()
            );
        } catch (RuntimeException ex) {
            log.warn(
                    "Échec du traitement de la notification, correlationId={}",
                    event.correlationId(),
                    ex
            );
        }
    }
}
