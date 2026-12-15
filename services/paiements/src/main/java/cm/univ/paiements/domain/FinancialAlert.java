package cm.univ.paiements.domain;

import jakarta.persistence.*;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

/** Alerte financière (BF9, scénario 4) : un dossier a été rejeté alors que ses frais étaient payés. */
@Entity
@Table(name = "financial_alerts")
public class FinancialAlert {
    public static final String REJECTED_AFTER_PAYMENT = "REJECTED_AFTER_PAYMENT";

    @Id private UUID id;
    @Column(nullable = false, length = 40) private String type;
    @Column(name = "payment_id", nullable = false) private UUID paymentId;
    @Column(name = "payment_ref", nullable = false, length = 30) private String paymentRef;
    @Column(name = "enrollment_id", nullable = false) private UUID enrollmentId;
    @Column(nullable = false) private long amount;
    @Column(nullable = false, length = 500) private String message;
    @Column(nullable = false) private boolean resolved;
    @Column(name = "created_at", nullable = false) private Instant createdAt;

    protected FinancialAlert() { }

    public static FinancialAlert rejectedAfterPayment(Payment payment) {
        FinancialAlert alert = new FinancialAlert();
        alert.id = UUID.randomUUID();
        alert.type = REJECTED_AFTER_PAYMENT;
        alert.paymentId = payment.getId();
        alert.paymentRef = payment.getPaymentRef();
        alert.enrollmentId = payment.getEnrollmentId();
        alert.amount = payment.getAmount();
        alert.message = "Dossier rejeté alors que le paiement " + payment.getPaymentRef()
                + " est confirmé. Remboursement à traiter hors plateforme.";
        alert.createdAt = Instant.now().truncatedTo(ChronoUnit.MICROS);
        return alert;
    }

    public UUID getId() { return id; }
    public String getType() { return type; }
    public UUID getPaymentId() { return paymentId; }
    public String getPaymentRef() { return paymentRef; }
    public UUID getEnrollmentId() { return enrollmentId; }
    public long getAmount() { return amount; }
    public String getMessage() { return message; }
    public boolean isResolved() { return resolved; }
    public Instant getCreatedAt() { return createdAt; }
}
