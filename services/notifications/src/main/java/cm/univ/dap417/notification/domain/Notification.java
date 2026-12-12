package cm.univ.dap417.notification.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

@Entity
@Table(name = "notifications")
public class Notification {
    @Id @GeneratedValue(strategy = GenerationType.UUID) private UUID id;
    @Column(name = "recipient_user_id", nullable = false) private UUID recipientUserId;
    @Column(name = "recipient_email", length = 254) private String recipientEmail;
    @Column(name = "source_service", nullable = false, length = 50) private String sourceService;
    @Enumerated(EnumType.STRING) @Column(name = "event_type", nullable = false, length = 40) private EventType eventType;
    @Column(nullable = false, length = 200) private String title;
    @Column(nullable = false, length = 2000) private String message;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Channel channel;
    @Column(name = "is_read", nullable = false) private boolean read;
    @Column(name = "read_at") private Instant readAt;
    @Enumerated(EnumType.STRING) @Column(name = "delivery_status", nullable = false, length = 20) private DeliveryStatus deliveryStatus;
    @Column(nullable = false) private int attempts;
    @Column(name = "next_attempt_at") private Instant nextAttemptAt;
    @Column(name = "last_error", length = 500) private String lastError;
    @Column(name = "sent_at") private Instant sentAt;
    @Column(name = "correlation_id", length = 100) private String correlationId;
    @Column(name = "created_at", nullable = false) private Instant createdAt;

    protected Notification() { }

    public Notification(UUID recipientUserId, String recipientEmail, String sourceService, EventType eventType,
                        String title, String message, Channel channel, String correlationId, Instant now) {
        this.recipientUserId = recipientUserId;
        this.recipientEmail = recipientEmail;
        this.sourceService = sourceService;
        this.eventType = eventType;
        this.title = title;
        this.message = message;
        this.channel = channel;
        this.correlationId = correlationId;
        this.createdAt = now;
    }

    /** Un e-mail est à envoyer : la file de reprise le prend dès maintenant. */
    public void queueEmail(Instant now) { deliveryStatus = DeliveryStatus.A_ENVOYER; nextAttemptAt = now; }

    /** Rien à envoyer par e-mail : la notification est déjà livrée dans l'application. */
    public void deliveredInApp(Instant now) { deliveryStatus = DeliveryStatus.ENVOYE; sentAt = now; }

    /** E-mail impossible (adresse absente) pour une notification « e-mail seulement ». */
    public void undeliverable(String reason) { deliveryStatus = DeliveryStatus.ECHEC; lastError = reason; }

    public void markSent(Instant now) {
        attempts++;
        deliveryStatus = DeliveryStatus.ENVOYE;
        sentAt = now;
        nextAttemptAt = null;
        lastError = null;
    }

    /** Échec d'un essai : nouvel essai après {@code retryAt}, abandon au-delà de {@code maxAttempts}. */
    public void markFailed(String error, Instant retryAt, int maxAttempts) {
        attempts++;
        lastError = error == null ? "Erreur inconnue" : error.length() > 500 ? error.substring(0, 500) : error;
        if (attempts >= maxAttempts) {
            deliveryStatus = DeliveryStatus.ECHEC;
            nextAttemptAt = null;
        } else {
            nextAttemptAt = retryAt;
        }
    }

    /** Idempotent : une notification déjà lue garde sa date de lecture. */
    public void markRead(Instant now) {
        if (!read) { read = true; readAt = now.truncatedTo(java.time.temporal.ChronoUnit.MICROS); }
    }

    public UUID getId() { return id; }
    public UUID getRecipientUserId() { return recipientUserId; }
    public String getRecipientEmail() { return recipientEmail; }
    public String getSourceService() { return sourceService; }
    public EventType getEventType() { return eventType; }
    public String getTitle() { return title; }
    public String getMessage() { return message; }
    public Channel getChannel() { return channel; }
    public boolean isRead() { return read; }
    public Instant getReadAt() { return readAt; }
    public DeliveryStatus getDeliveryStatus() { return deliveryStatus; }
    public int getAttempts() { return attempts; }
    public Instant getNextAttemptAt() { return nextAttemptAt; }
    public String getLastError() { return lastError; }
    public Instant getSentAt() { return sentAt; }
    public String getCorrelationId() { return correlationId; }
    public Instant getCreatedAt() { return createdAt; }
}
