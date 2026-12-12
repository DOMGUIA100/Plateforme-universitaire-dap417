package cm.univ.dap417.notification.service;

import java.util.UUID;

/** Publié quand une notification avec e-mail est enregistrée : un premier essai part aussitôt après validation. */
public record NotificationAccepted(UUID id) { }
