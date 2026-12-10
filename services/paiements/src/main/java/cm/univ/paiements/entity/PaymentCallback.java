
package cm.univ.paiements.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(
    name = "payment_callbacks",
    schema = "schema_payments"
)
public class PaymentCallback {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "payment_ref", nullable = false, length = 50)
    private String paymentRef;

    @Column(name = "raw_status", nullable = false, length = 100)
    private String rawStatus;

    @Column(name = "signature_valid", nullable = false)
    private boolean signatureValid;

    @Column(name = "ignored_because_final", nullable = false)
    private boolean ignoredBecauseFinal = false;

    @Column(name = "received_at", nullable = false, updatable = false)
    private LocalDateTime receivedAt;

    @PrePersist
    protected void onCreate() {
        receivedAt = LocalDateTime.now();
    }

    public PaymentCallback() {
    }

    public Long getId() {
        return id;
    }

    public String getPaymentRef() {
        return paymentRef;
    }

    public void setPaymentRef(String paymentRef) {
        this.paymentRef = paymentRef;
    }

    public String getRawStatus() {
        return rawStatus;
    }

    public void setRawStatus(String rawStatus) {
        this.rawStatus = rawStatus;
    }

    public boolean isSignatureValid() {
        return signatureValid;
    }

    public void setSignatureValid(boolean signatureValid) {
        this.signatureValid = signatureValid;
    }

    public boolean isIgnoredBecauseFinal() {
        return ignoredBecauseFinal;
    }

    public void setIgnoredBecauseFinal(boolean ignoredBecauseFinal) {
        this.ignoredBecauseFinal = ignoredBecauseFinal;
    }

    public LocalDateTime getReceivedAt() {
        return receivedAt;
    }
}
