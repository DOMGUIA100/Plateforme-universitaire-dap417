package cm.univ.paiements.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.util.UUID;

/** Trace d'un rappel de l'opérateur, conservée même s'il est ignoré (scénario 2). */
@Entity
@Table(name = "payment_callbacks")
public class PaymentCallback {
    public enum Outcome { APPLIQUE, DEJA_FINAL, DOUBLON }

    @Id private UUID id;
    @Column(name = "event_id", nullable = false, length = 100) private String eventId;
    @Column(name = "payment_ref", nullable = false, length = 30) private String paymentRef;
    @Column(nullable = false, length = 10) private String status;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private Outcome outcome;
    @Column(name = "received_at", nullable = false) private Instant receivedAt;

    protected PaymentCallback() { }

    public PaymentCallback(String eventId, String paymentRef, String status, Outcome outcome) {
        this.id = UUID.randomUUID();
        this.eventId = eventId;
        this.paymentRef = paymentRef;
        this.status = status;
        this.outcome = outcome;
        this.receivedAt = Instant.now();
    }

    public String getEventId() { return eventId; }
    public String getPaymentRef() { return paymentRef; }
    public String getStatus() { return status; }
    public Outcome getOutcome() { return outcome; }
    public Instant getReceivedAt() { return receivedAt; }
}
