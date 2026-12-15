
package cm.univ.paiements.dto;

import cm.univ.paiements.entity.PaymentChannel;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

import java.math.BigDecimal;
import java.util.UUID;

public class CreatePaymentRequest {

    @NotNull(message = "L'identifiant de l'inscription est obligatoire")
    private UUID enrollmentId;

    @NotNull(message = "L'identifiant de l'etudiant est obligatoire")
    private UUID studentUserId;

    @NotNull(message = "Le montant est obligatoire")
    @DecimalMin(value = "0.01", message = "Le montant doit etre superieur a zero")
    @Digits(integer = 8, fraction = 2,
            message = "Le montant doit contenir au maximum 8 chiffres avant et 2 apres la virgule")
    private BigDecimal amount;

    @NotNull(message = "Le canal de paiement est obligatoire")
    private PaymentChannel channel;

    public CreatePaymentRequest() {
    }

    public UUID getEnrollmentId() {
        return enrollmentId;
    }

    public void setEnrollmentId(UUID enrollmentId) {
        this.enrollmentId = enrollmentId;
    }

    public UUID getStudentUserId() {
        return studentUserId;
    }

    public void setStudentUserId(UUID studentUserId) {
        this.studentUserId = studentUserId;
    }

    public BigDecimal getAmount() {
        return amount;
    }

    public void setAmount(BigDecimal amount) {
        this.amount = amount;
    }

    public PaymentChannel getChannel() {
        return channel;
    }

    public void setChannel(PaymentChannel channel) {
        this.channel = channel;
    }
}
