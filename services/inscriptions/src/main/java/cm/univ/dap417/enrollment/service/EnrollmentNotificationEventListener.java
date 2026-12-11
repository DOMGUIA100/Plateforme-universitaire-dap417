package cm.univ.dap417.enrollment.service;

import cm.univ.dap417.enrollment.client.EnrollmentNotificationClient;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class EnrollmentNotificationEventListener {
    private final EnrollmentNotificationClient notifications;

    public EnrollmentNotificationEventListener(EnrollmentNotificationClient notifications) {
        this.notifications = notifications;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(EnrollmentNotificationRequested event) {
        notifications.notifyStudent(event.userId(), event.email(), event.eventType(),
                event.title(), event.message(), event.correlationId());
    }
}
