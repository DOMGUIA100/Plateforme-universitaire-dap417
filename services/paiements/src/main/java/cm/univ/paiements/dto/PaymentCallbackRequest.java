package cm.univ.paiements.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

public record PaymentCallbackRequest(

        @NotBlank
        @Size(max = 50)
        String paymentRef,

        @NotBlank
        @Size(max = 100)
        String status,

        @Size(max = 100)
        String operatorTxId

) {
}