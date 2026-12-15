package cm.univ.paiements.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/** Paiement des frais d'une inscription. {@code EN_ATTENTE} → {@code CONFIRME} | {@code ECHOUE} | {@code ANNULE}. */
@Entity
@Table(name = "payments")
public class Payment {
    @Id private UUID id;
    @Column(name = "payment_ref", nullable = false, unique = true, length = 30) private String paymentRef;
    @Column(name = "enrollment_id", nullable = false) private UUID enrollmentId;
    @Column(name = "student_user_id", nullable = false) private UUID studentUserId;
    @Column(name = "student_email", length = 254) private String studentEmail;
    @Column(name = "idempotency_key", nullable = false, length = 64) private String idempotencyKey;
    @Column(nullable = false) private long amount;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private PaymentChannel channel;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 20) private PaymentStatus status;
    @Column(name = "confirmed_by") private UUID confirmedBy;
    @Column(name = "confirmation_comment", length = 500) private String confirmationComment;
    @Column(name = "created_at", nullable = false, updatable = false) private Instant createdAt;
    @Column(name = "updated_at", nullable = false) private Instant updatedAt;

    protected Payment() { }

    public Payment(String paymentRef, UUID enrollmentId, UUID studentUserId, String studentEmail,
                   String idempotencyKey, long amount, PaymentChannel channel) {
        this.id = UUID.randomUUID();
        this.paymentRef = paymentRef;
        this.enrollmentId = enrollmentId;
        this.studentUserId = studentUserId;
        this.studentEmail = studentEmail;
        this.idempotencyKey = idempotencyKey;
        this.amount = amount;
        this.channel = channel;
        this.status = PaymentStatus.EN_ATTENTE;
    }

    @PrePersist void create() { createdAt = now(); updatedAt = createdAt; }
    @PreUpdate void update() { updatedAt = now(); }

    private static Instant now() { return Instant.now().truncatedTo(ChronoUnit.MICROS); }

    /** Rappel de l'opérateur ou confirmation hors ligne : seul un paiement EN_ATTENTE change d'état. */
    public void settle(PaymentStatus outcome) {
        if (status.isFinal()) throw new IllegalStateException("Paiement déjà dans un état final : " + status);
        status = outcome;
    }

    public void confirmOffline(UUID agentId, String comment) {
        settle(PaymentStatus.CONFIRME);
        confirmedBy = agentId;
        confirmationComment = comment;
    }

    public UUID getId() { return id; }
    public String getPaymentRef() { return paymentRef; }
    public UUID getEnrollmentId() { return enrollmentId; }
    public UUID getStudentUserId() { return studentUserId; }
    public String getStudentEmail() { return studentEmail; }
    public String getIdempotencyKey() { return idempotencyKey; }
    public long getAmount() { return amount; }
    public PaymentChannel getChannel() { return channel; }
    public PaymentStatus getStatus() { return status; }
    public UUID getConfirmedBy() { return confirmedBy; }
    public String getConfirmationComment() { return confirmationComment; }
    public Instant getCreatedAt() { return createdAt; }
    public Instant getUpdatedAt() { return updatedAt; }
}
