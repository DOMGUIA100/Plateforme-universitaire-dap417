package cm.univ.dap417.notification.controller;

import cm.univ.dap417.notification.common.AppPrincipal;
import cm.univ.dap417.notification.dto.NotificationResponse;
import cm.univ.dap417.notification.dto.UnreadCountResponse;
import cm.univ.dap417.notification.service.NotificationService;
import org.springframework.data.domain.Page;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Notifications de l'utilisateur connecté (BF12) : liste, compteur du badge, lecture. */
@RestController
public class NotificationController {
    private final NotificationService service;
    private final cm.univ.dap417.notification.service.EmailPreferenceService preferences;

    public NotificationController(NotificationService service,
                                  cm.univ.dap417.notification.service.EmailPreferenceService preferences) {
        this.service = service;
        this.preferences = preferences;
    }

    /** Amélioration 23 : e-mails essentiels (non réglables) et e-mails au choix de l'utilisateur. */
    @GetMapping("/api/notifications/my/preferences")
    public cm.univ.dap417.notification.dto.EmailPreferencesResponse preferences(@AuthenticationPrincipal AppPrincipal principal) {
        return preferences.mine(principal);
    }

    @PutMapping("/api/notifications/my/preferences")
    public cm.univ.dap417.notification.dto.EmailPreferencesResponse updatePreferences(
            @jakarta.validation.Valid @RequestBody cm.univ.dap417.notification.dto.EmailPreferencesRequest request,
            @AuthenticationPrincipal AppPrincipal principal) {
        return preferences.update(request, principal);
    }

    @GetMapping("/api/notifications/my")
    public Page<NotificationResponse> mine(@RequestParam(defaultValue = "false") boolean unreadOnly,
                                           @RequestParam(defaultValue = "0") int page,
                                           @RequestParam(defaultValue = "20") int size,
                                           @AuthenticationPrincipal AppPrincipal principal) {
        return service.mine(unreadOnly, page, size, principal);
    }

    @GetMapping("/api/notifications/my/unread-count")
    public UnreadCountResponse unreadCount(@AuthenticationPrincipal AppPrincipal principal) {
        return service.unreadCount(principal);
    }

    /** Renvoie le nombre de notifications qui viennent d'être marquées comme lues. */
    @PatchMapping("/api/notifications/my/read-all")
    public UnreadCountResponse markAllRead(@AuthenticationPrincipal AppPrincipal principal) {
        return service.markAllRead(principal);
    }

    @PatchMapping("/api/notifications/{id}/read")
    public NotificationResponse markRead(@PathVariable UUID id, @AuthenticationPrincipal AppPrincipal principal) {
        return service.markRead(id, principal);
    }
}
