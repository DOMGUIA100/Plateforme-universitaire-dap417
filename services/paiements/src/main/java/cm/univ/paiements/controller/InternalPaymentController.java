package cm.univ.paiements.controller;

import cm.univ.paiements.common.ApiException;
import cm.univ.paiements.dto.FlagRejectedEnrollmentRequest;
import cm.univ.paiements.dto.PaymentStatusSummary;
import cm.univ.paiements.service.PaymentService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.UUID;

/**
 * Appelé par Inscriptions avec le jeton interne (comparaison en temps constant, CONVENTIONS M3-10),
 * jamais par le navigateur : la Gateway bloque {@code /internal}.
 */
@RestController
@RequestMapping("/api/payments/internal")
public class InternalPaymentController {
    private final PaymentService service;
    private final byte[] internalToken;

    public InternalPaymentController(PaymentService service, @Value("${security.internal-token}") String internalToken) {
        this.service = service;
        this.internalToken = internalToken.getBytes(StandardCharsets.UTF_8);
    }

    @GetMapping("/by-enrollment/{enrollmentId}")
    public PaymentStatusSummary byEnrollment(@RequestHeader(name = "X-Internal-Service-Token", required = false) String token,
                                             @PathVariable UUID enrollmentId) {
        checkToken(token);
        return service.byEnrollment(enrollmentId);
    }

    @PostMapping("/flag-rejected-enrollment")
    public ResponseEntity<Void> flagRejected(@RequestHeader(name = "X-Internal-Service-Token", required = false) String token,
                                             @Valid @RequestBody FlagRejectedEnrollmentRequest request) {
        checkToken(token);
        service.flagRejectedEnrollment(request.enrollmentId());
        return ResponseEntity.noContent().build();
    }

    private void checkToken(String token) {
        if (token == null || !MessageDigest.isEqual(internalToken, token.getBytes(StandardCharsets.UTF_8))) {
            throw ApiException.forbidden("Jeton interne invalide.");
        }
    }
}
