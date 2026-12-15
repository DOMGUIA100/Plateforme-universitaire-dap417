package cm.univ.dap417.enrollment.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.util.UUID;

/** Paiement confirmé, signalé par le service Paiements (route interne). */
public record PaymentConfirmedEvent(
        @NotNull UUID enrollmentId,
        @NotBlank @Size(max = 80) String paymentRef) { }
