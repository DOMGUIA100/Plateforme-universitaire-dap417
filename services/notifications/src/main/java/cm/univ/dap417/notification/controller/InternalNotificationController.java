package cm.univ.dap417.notification.controller;

import cm.univ.dap417.notification.common.ApiException;
import cm.univ.dap417.notification.dto.NotificationRequest;
import cm.univ.dap417.notification.service.NotificationService;
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RestController;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** Appelé par les autres services (jeton interne), jamais par le navigateur : la Gateway bloque /internal. */
@RestController
public class InternalNotificationController {
    private final NotificationService service;
    private final byte[] internalToken;

    public InternalNotificationController(NotificationService service,
                                          @Value("${security.internal-token}") String internalToken) {
        this.service = service;
        this.internalToken = internalToken.getBytes(StandardCharsets.UTF_8);
    }

    /** 202 : la notification est enregistrée ; l'appelant n'attend pas l'envoi de l'e-mail. */
    @PostMapping("/api/notifications/internal")
    public ResponseEntity<Void> create(
            @RequestHeader(name = "X-Internal-Service-Token", required = false) String token,
            @Valid @RequestBody NotificationRequest request) {
        if (token == null || !MessageDigest.isEqual(internalToken, token.getBytes(StandardCharsets.UTF_8))) {
            throw ApiException.forbidden("Jeton interne invalide.");
        }
        service.accept(request);
        return ResponseEntity.accepted().build();
    }
}
