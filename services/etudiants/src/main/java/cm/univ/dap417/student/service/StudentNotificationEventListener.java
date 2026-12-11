package cm.univ.dap417.student.service;

import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionPhase;
import org.springframework.transaction.event.TransactionalEventListener;

@Component
public class StudentNotificationEventListener {
    private final StudentNotificationClient client;

    public StudentNotificationEventListener(StudentNotificationClient client) {
        this.client = client;
    }

    @TransactionalEventListener(phase = TransactionPhase.AFTER_COMMIT)
    public void afterCommit(StudentNotificationRequested event) {
        client.notifyStudent(event.recipientUserId(), event.recipientEmail(), event.eventType(),
                event.title(), event.message(), event.correlationId());
    }
}
