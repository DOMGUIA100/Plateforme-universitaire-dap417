package cm.univ.paiements.controller;

import cm.univ.paiements.common.ApiException;
import cm.univ.paiements.common.AppPrincipal;
import cm.univ.paiements.domain.PaymentStatus;
import cm.univ.paiements.dto.FinancialAlertResponse;
import cm.univ.paiements.dto.OfflineConfirmationRequest;
import cm.univ.paiements.dto.PaymentCreateRequest;
import cm.univ.paiements.dto.PaymentResponse;
import cm.univ.paiements.service.CallbackService;
import cm.univ.paiements.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.Page;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Routes {@code /api/payments} du contrat (BF8, BF9). */
@RestController
@RequestMapping("/api/payments")
public class PaymentController {
    private final PaymentService service;
    private final CallbackService callbacks;

    public PaymentController(PaymentService service, CallbackService callbacks) {
        this.service = service;
        this.callbacks = callbacks;
    }

    /** 201 à la création, 200 pour un rejeu de la même {@code Idempotency-Key} (scénario 3). */
    @PostMapping
    public ResponseEntity<PaymentResponse> create(
            @RequestHeader(name = "Idempotency-Key", required = false) String idempotencyKey,
            @Valid @RequestBody PaymentCreateRequest request,
            @AuthenticationPrincipal AppPrincipal principal) {
        PaymentService.Created created;
        try {
            created = service.create(request, idempotencyKey, principal);
        } catch (DataIntegrityViolationException collision) {
            // Deux envois simultanés : la même clé a déjà gagné (rejeu), sinon un autre paiement est en cours.
            PaymentResponse winner = service.replay(idempotencyKey, principal).orElseThrow(() -> ApiException.conflict(
                    "PAYMENT_IN_PROGRESS", "Un paiement est déjà en cours pour cette inscription : attendez sa confirmation."));
            return ResponseEntity.ok(winner);
        }
        return ResponseEntity.status(created.replay() ? HttpStatus.OK : HttpStatus.CREATED).body(created.payment());
    }

    @GetMapping
    public Page<PaymentResponse> list(@RequestParam(required = false) PaymentStatus status,
                                      @RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size,
                                      @AuthenticationPrincipal AppPrincipal principal) {
        return service.list(status, page, size, principal);
    }

    @GetMapping("/my")
    public Page<PaymentResponse> mine(@RequestParam(defaultValue = "0") int page,
                                      @RequestParam(defaultValue = "20") int size,
                                      @AuthenticationPrincipal AppPrincipal principal) {
        return service.mine(page, size, principal);
    }

    @GetMapping("/alerts")
    public Page<FinancialAlertResponse> alerts(@RequestParam(defaultValue = "false") boolean resolved,
                                               @RequestParam(defaultValue = "0") int page,
                                               @RequestParam(defaultValue = "20") int size,
                                               @AuthenticationPrincipal AppPrincipal principal) {
        return service.alerts(resolved, page, size, principal);
    }

    @GetMapping("/{id}")
    public PaymentResponse get(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.get(id, principal);
    }

    @PatchMapping("/{id}/offline-confirmation")
    public PaymentResponse confirmOffline(@PathVariable UUID id,
                                          @Valid @RequestBody(required = false) OfflineConfirmationRequest request,
                                          @AuthenticationPrincipal AppPrincipal principal) {
        return service.confirmOffline(id, request, principal);
    }

    /** Rappel de l'opérateur : corps lu brut, car la signature porte sur les octets reçus. */
    @PostMapping("/callback")
    public ResponseEntity<Void> callback(@RequestHeader(name = "X-Timestamp", required = false) String timestamp,
                                         @RequestHeader(name = "X-Signature", required = false) String signature,
                                         @RequestBody(required = false) String rawBody) {
        callbacks.handle(timestamp, signature, rawBody);
        return ResponseEntity.noContent().build();
    }
}
