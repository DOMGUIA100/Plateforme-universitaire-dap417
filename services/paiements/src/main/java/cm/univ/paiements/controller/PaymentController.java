
package cm.univ.paiements.controller;

import cm.univ.paiements.common.AppPrincipal;
import cm.univ.paiements.dto.CreatePaymentRequest;
import cm.univ.paiements.dto.FlagRejectedEnrollmentRequest;
import cm.univ.paiements.dto.PaymentCreationResult;
import cm.univ.paiements.dto.PaymentInfoResponse;
import cm.univ.paiements.dto.PaymentResponse;
import cm.univ.paiements.entity.Payment;
import cm.univ.paiements.exception.InternalServiceUnauthorizedException;
import cm.univ.paiements.service.PaymentCallbackService;
import cm.univ.paiements.service.PaymentService;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.validation.annotation.Validated;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;

@RestController
@RequestMapping("/api/payments")
@Validated
public class PaymentController {

    private final PaymentService paymentService;
    private final PaymentCallbackService paymentCallbackService;
    private final String internalServiceToken;

    public PaymentController(
            PaymentService paymentService,
            PaymentCallbackService paymentCallbackService,
            @Value("${security.internal-token}") String internalServiceToken) {

        this.paymentService = paymentService;
        this.paymentCallbackService = paymentCallbackService;
        this.internalServiceToken = internalServiceToken;
    }

    /**
     * Cree un paiement pour l'utilisateur authentifie.
     */
    @PostMapping
    public ResponseEntity<PaymentResponse> createPayment(
            @RequestHeader("Idempotency-Key") String idempotencyKey,
            @Valid @RequestBody CreatePaymentRequest request,
            @AuthenticationPrincipal AppPrincipal principal) {

        requireRole(principal, "STUDENT");

        // L'identite de l'etudiant vient du JWT, jamais du corps HTTP.
        request.setStudentUserId(principal.userId());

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
     * Retourne les paiements de l'utilisateur connecte avec pagination.
     */
    @GetMapping("/my")
    public ResponseEntity<Page<PaymentResponse>> getMyPayments(
            @AuthenticationPrincipal AppPrincipal principal,
            @RequestParam(defaultValue = "0") @Min(0) int page,
            @RequestParam(defaultValue = "20") @Min(1) @Max(100) int size) {

        requireRole(principal, "STUDENT");

        Pageable pageable = PageRequest.of(
                page,
                size,
                Sort.by(Sort.Direction.DESC, "createdAt")
        );

        Page<PaymentResponse> responses = paymentService
                .findMyPayments(principal.userId(), pageable)
                .map(PaymentResponse::fromEntity);

        return ResponseEntity.ok(responses);
    }

    /**
     * Consultation interne d'un paiement par inscription.
     */
    @GetMapping("/internal/by-enrollment/{enrollmentId}")
    public ResponseEntity<PaymentInfoResponse> getPaymentByEnrollment(
            @PathVariable UUID enrollmentId,
            @RequestHeader("X-Internal-Service-Token") String token,
            @RequestHeader(
                    value = "X-Correlation-Id",
                    required = false
            ) String correlationId) {

        validateInternalToken(token);

        return paymentService.findByEnrollmentId(enrollmentId)
                .map(payment -> ResponseEntity.ok(
                        new PaymentInfoResponse(
                                payment.getPaymentRef(),
                                payment.getStatus().name()
                        )
                ))
                .orElseGet(() -> ResponseEntity.notFound().build());
    }

    /**
     * Signale un paiement confirme associe a une inscription rejetee.
     */
    @PostMapping("/internal/flag-rejected-enrollment")
    public ResponseEntity<Void> flagRejectedEnrollment(
            @RequestHeader("X-Internal-Service-Token") String token,
            @RequestHeader(
                    value = "X-Correlation-Id",
                    required = false
            ) String correlationId,
            @Valid @RequestBody FlagRejectedEnrollmentRequest request) {

        validateInternalToken(token);

        paymentService.flagRejectedEnrollment(request.enrollmentId());

        return ResponseEntity.noContent().build();
    }

    /**
     * Confirme un paiement hors ligne.
     * Reserve aux agents financiers et administrateurs.
     */
    @PatchMapping("/{id}/confirm-offline")
    public ResponseEntity<PaymentResponse> confirmOfflinePayment(
            @PathVariable Long id,
            @AuthenticationPrincipal AppPrincipal principal) {

        requireStaff(principal);

        Payment payment = paymentService.confirmOfflinePaymentById(
                id,
                principal.userId()
        );

        return ResponseEntity.ok(PaymentResponse.fromEntity(payment));
    }

    /**
     * Consultation d'un paiement par sa reference.
     * Un etudiant ne peut consulter que ses propres paiements.
     */
    @GetMapping("/{paymentRef}")
    public ResponseEntity<PaymentResponse> getPaymentByReference(
            @PathVariable String paymentRef,
            @AuthenticationPrincipal AppPrincipal principal) {

        Payment payment = paymentService.findByPaymentRef(paymentRef)
                .orElse(null);

        if (payment == null) {
            return ResponseEntity.notFound().build();
        }

        if (principal == null
                || (!principal.isStaff()
                && !payment.getStudentUserId().equals(principal.userId()))) {
            throw new AccessDeniedException(
                    "Vous ne pouvez pas consulter ce paiement."
            );
        }

        return ResponseEntity.ok(PaymentResponse.fromEntity(payment));
    }

    /**
     * Recoit et traite un callback signe de l'operateur.
     */
    @PostMapping("/callback")
    public ResponseEntity<Void> receiveCallback(
            @RequestBody String rawPayload,
            @RequestHeader(
                    value = "X-Callback-Signature",
                    required = false
            ) String signature) {

        paymentCallbackService.processCallback(rawPayload, signature);

        return ResponseEntity.noContent().build();
    }

    private void requireRole(AppPrincipal principal, String role) {
        if (principal == null || !principal.hasRole(role)) {
            throw new AccessDeniedException(
                    "Vous ne disposez pas des droits necessaires."
            );
        }
    }

    private void requireStaff(AppPrincipal principal) {
        if (principal == null || !principal.isStaff()) {
            throw new AccessDeniedException(
                    "Cette operation est reservee au personnel financier."
            );
        }
    }

    /**
     * Verifie le secret partage entre les microservices.
     */
    private void validateInternalToken(String receivedToken) {

        if (internalServiceToken == null
                || internalServiceToken.isBlank()
                || receivedToken == null
                || receivedToken.isBlank()) {

            throw new InternalServiceUnauthorizedException(
                    "Jeton interne invalide."
            );
        }

        boolean valid = MessageDigest.isEqual(
                internalServiceToken.getBytes(StandardCharsets.UTF_8),
                receivedToken.getBytes(StandardCharsets.UTF_8)
        );

        if (!valid) {
            throw new InternalServiceUnauthorizedException(
                    "Jeton interne invalide."
            );
        }
    }
}
