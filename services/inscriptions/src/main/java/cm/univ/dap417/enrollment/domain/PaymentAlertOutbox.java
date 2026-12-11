package cm.univ.dap417.enrollment.domain;

import jakarta.persistence.*;
import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "payment_alert_outbox")
public class PaymentAlertOutbox {
    @Id @GeneratedValue(strategy = GenerationType.UUID)
    private UUID id;
    @Column(name = "enrollment_id", nullable = false)
    private UUID enrollmentId;
    @Column(name = "correlation_id", length = 100)
    private String correlationId;
    @Column(name = "status", nullable = false, length = 20)
    private String status = "A_ENVOYER";
    @Column(name = "retry_count", nullable = false)
    private int retryCount;
    @Column(name = "next_attempt_at", nullable = false)
    private Instant nextAttemptAt;
    @Column(name = "created_at", nullable = false)
    private Instant createdAt;
    @Column(name = "delivered_at")
    private Instant deliveredAt;
    @Column(name = "last_error", length = 1000)
    private String lastError;

    protected PaymentAlertOutbox() { }

    public PaymentAlertOutbox(UUID enrollmentId, String correlationId) {
        this.enrollmentId = enrollmentId;
        this.correlationId = correlationId;
        this.status = "A_ENVOYER";
        this.retryCount = 0;
        this.createdAt = Instant.now();
        this.nextAttemptAt = this.createdAt;
    }

    public UUID getId() { return id; }
    public UUID getEnrollmentId() { return enrollmentId; }
    public String getCorrelationId() { return correlationId; }
    public String getStatus() { return status; }
    public int getRetryCount() { return retryCount; }
    public Instant getNextAttemptAt() { return nextAttemptAt; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getDeliveredAt() { return deliveredAt; }
    public String getLastError() { return lastError; }

    public void markDelivered() {
        this.status = "ENVOYEE";
        this.deliveredAt = Instant.now();
        this.lastError = null;
    }

    public void markAttemptFailed(String reason) {
        this.retryCount++;
        long delaySeconds = Math.min(3600L, 60L * this.retryCount);
        this.nextAttemptAt = Instant.now().plusSeconds(delaySeconds);
        this.lastError = reason == null ? "Service Paiements indisponible." : reason.substring(0, Math.min(reason.length(), 1000));
    }
}
