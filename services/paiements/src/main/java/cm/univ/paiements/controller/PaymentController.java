
package cm.univ.paiements.controller;

import cm.univ.paiements.dto.CreatePaymentRequest;
import cm.univ.paiements.dto.PaymentCreationResult;
import cm.univ.paiements.dto.PaymentResponse;
import cm.univ.paiements.service.PaymentService;
import cm.univ.paiements.service.PaymentCallbackService;

import jakarta.validation.Valid;

import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.UUID;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;
    private final PaymentCallbackService paymentCallbackService;

    public PaymentController(
            PaymentService paymentService,
            PaymentCallbackService paymentCallbackService) {

        this.paymentService = paymentService;
        this.paymentCallbackService = paymentCallbackService;
    }

    /**
     * CrÃ©e un paiement ou retourne le paiement
     * dÃ©jÃ  crÃ©Ã© pour la mÃªme clÃ© d'idempotence.
     */
    @PostMapping
    public ResponseEntity<PaymentResponse> createPayment(
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody CreatePaymentRequest request) {

        PaymentCreationResult result = paymentService.createPayment(
                request,
                idempotencyKey
        );

        PaymentResponse response =
                PaymentResponse.fromEntity(result.payment());

        HttpStatus status = result.created()
                ? HttpStatus.CREATED
                : HttpStatus.OK;

        return ResponseEntity.status(status).body(response);
    }

    /**
     * Consultation temporaire des paiements d'un Ã©tudiant.
     * Ã€ sÃ©curiser avec le JWT lors de l'intÃ©gration.
     */
    @GetMapping("/my")
    public ResponseEntity<List<PaymentResponse>> getMyPayments(
            @RequestParam UUID studentUserId) {

        List<PaymentResponse> responses = paymentService
                .findMyPayments(studentUserId)
                .stream()
                .map(PaymentResponse::fromEntity)
                .toList();

        return ResponseEntity.ok(responses);
    }

    /**
     * Consulte un paiement Ã  partir de sa rÃ©fÃ©rence.
     */
    @GetMapping("/{paymentRef}")
    public ResponseEntity<PaymentResponse> getPaymentByReference(
            @PathVariable String paymentRef) {

        return paymentService.findByPaymentRef(paymentRef)
                .map(PaymentResponse::fromEntity)
                .map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /**
     * ReÃ§oit et traite un callback signÃ© de l'opÃ©rateur.
     */
    @PostMapping("/callback")
    public ResponseEntity<Void> receiveCallback(
            @RequestBody String rawPayload,
            @RequestHeader(
                    value = "X-Callback-Signature",
                    required = false
            ) String signature) {

        paymentCallbackService.processCallback(
                rawPayload,
                signature
        );

        return ResponseEntity.noContent().build();
    }
}
