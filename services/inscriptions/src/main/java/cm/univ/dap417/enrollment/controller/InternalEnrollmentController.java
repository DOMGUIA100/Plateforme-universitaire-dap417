package cm.univ.dap417.enrollment.controller;

import cm.univ.dap417.enrollment.common.ApiException;
import cm.univ.dap417.enrollment.dto.DocumentReviewedEvent;
import cm.univ.dap417.enrollment.service.EnrollmentService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Routes appelées par les autres services, jamais par le navigateur (la Gateway bloque /internal/). */
@RestController
public class InternalEnrollmentController {
    private final EnrollmentService service;
    private final byte[] internalToken;

    public InternalEnrollmentController(EnrollmentService service,
                                        @Value("${security.internal-token}") String internalToken) {
        this.service = service;
        this.internalToken = internalToken.getBytes(StandardCharsets.UTF_8);
    }

    @PostMapping("/api/enrollments/internal/document-reviewed")
    public ResponseEntity<Void> documentReviewed(
            @RequestHeader(name = "X-Internal-Service-Token", required = false) String token,
            @Valid @RequestBody DocumentReviewedEvent event) {
        if (token == null || !MessageDigest.isEqual(internalToken, token.getBytes(StandardCharsets.UTF_8))) {
            throw new ApiException(HttpStatus.FORBIDDEN, "FORBIDDEN", "Jeton interne invalide.");
        }
        service.documentReviewed(event);
        return ResponseEntity.noContent().build();
    }
}
