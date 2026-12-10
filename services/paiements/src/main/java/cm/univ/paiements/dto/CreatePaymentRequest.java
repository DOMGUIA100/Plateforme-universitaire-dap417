
package cm.univ.paiements.dto;

import cm.univ.paiements.entity.PaymentChannel;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;

import java.math.BigDecimal;

public class CreatePaymentRequest {

    @NotNull(message = "L'identifiant de l'inscription est obligatoire")
    @Positive(message = "L'identifiant de l'inscription doit être positif")
    private Long enrollmentId;

    @NotNull(message = "L'identifiant de l'étudiant est obligatoire")
    @Positive(message = "L'identifiant de l'étudiant doit être positif")
    private Long studentUserId;

    @NotNull(message = "Le montant est obligatoire")
    @DecimalMin(value = "0.01", message = "Le montant doit être supérieur à zéro")
    @Digits(integer = 8, fraction = 2,
            message = "Le montant doit contenir au maximum 8 chiffres avant et 2 après la virgule")
    private BigDecimal amount;

    @NotNull(message = "Le canal de paiement est obligatoire")
    private PaymentChannel channel;

    public CreatePaymentRequest() {
    }

    public Long getEnrollmentId() {
        return enrollmentId;
    }

    public void setEnrollmentId(Long enrollmentId) {
        this.enrollmentId = enrollmentId;
    }

    public Long getStudentUserId() {
        return studentUserId;
    }

    public void setStudentUserId(Long studentUserId) {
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
