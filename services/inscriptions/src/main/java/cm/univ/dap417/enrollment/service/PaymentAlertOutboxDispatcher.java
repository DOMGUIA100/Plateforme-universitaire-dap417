package cm.univ.dap417.enrollment.service;

import cm.univ.dap417.enrollment.client.EnrollmentNotificationClient;
import cm.univ.dap417.enrollment.client.PaymentClient;
import cm.univ.dap417.enrollment.domain.PaymentAlertOutbox;
import cm.univ.dap417.enrollment.repository.PaymentAlertOutboxRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

import java.time.Instant;
import java.util.UUID;

@Component
public class PaymentAlertOutboxDispatcher {
    private static final Logger log = LoggerFactory.getLogger(PaymentAlertOutboxDispatcher.class);
    private final PaymentAlertOutboxRepository outbox;
    private final PaymentClient payments;
    private final EnrollmentNotificationClient notifications;

    public PaymentAlertOutboxDispatcher(PaymentAlertOutboxRepository outbox, PaymentClient payments,
                                        EnrollmentNotificationClient notifications) {
        this.outbox = outbox;
        this.payments = payments;
        this.notifications = notifications;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void afterCommit(PaymentAlertOutboxQueued event) {
        dispatch(event.outboxId());
        notifications.notifyFinance(event.financeMessage(), event.correlationId());
    }

    @Scheduled(fixedDelayString = "${app.outbox.poll-interval-ms:60000}")
    @Transactional
    public void retryPendingAlerts() {
        outbox.findTop50ByStatusAndNextAttemptAtLessThanEqualOrderByCreatedAtAsc("A_ENVOYER", Instant.now())
                .forEach(item -> dispatchInternal(item));
    }

    @Transactional
    public void dispatch(UUID outboxId) {
        outbox.findById(outboxId).ifPresent(this::dispatchInternal);
    }

    private void dispatchInternal(PaymentAlertOutbox item) {
        if ("ENVOYEE".equals(item.getStatus())) return;
        boolean sent = payments.flagRejectedEnrollment(item.getEnrollmentId(), item.getCorrelationId());
        if (sent) {
            item.markDelivered();
        } else {
            item.markAttemptFailed("Le signalement financier n'a pas pu être transmis à Paiements.");
            log.warn("Signalement financier en attente, enrollmentId={}, tentative={}",
                    item.getEnrollmentId(), item.getRetryCount());
        }
        outbox.save(item);
    }
}
