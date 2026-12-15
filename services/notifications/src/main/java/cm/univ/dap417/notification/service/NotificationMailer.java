package cm.univ.dap417.notification.service;

import cm.univ.dap417.notification.domain.EventType;
import cm.univ.dap417.notification.domain.Notification;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;

/** Rédige et envoie l'e-mail d'une notification. Lève une exception si le serveur SMTP refuse ou ne répond pas. */
@Component
public class NotificationMailer {
    private final JavaMailSender mail;
    private final String frontendUrl;
    private final String from;

    public NotificationMailer(JavaMailSender mail,
                              @Value("${notifications.frontend-url:http://localhost:4200}") String frontendUrl,
                              @Value("${notifications.mail-from:no-reply@univ.test}") String from) {
        this.mail = mail;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
        this.from = from;
    }

    public void send(Notification n) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(n.getRecipientEmail());
        message.setSubject(n.getTitle());
        message.setText(body(n));
        mail.send(message);
    }

    String body(Notification n) {
        Link link = link(n.getEventType());
        // Les agents n'ont pas de page « Notifications » : pas de renvoi vers l'espace étudiant.
        String space = link.path().startsWith("/etudiant")
                ? "Retrouvez toutes vos notifications dans votre espace : " + frontendUrl + "/etudiant/notifications\n\n"
                : "";
        return """
                Bonjour,

                %s

                %s : %s%s

                %sCe message est envoyé automatiquement par la plateforme universitaire, merci de ne pas y répondre.
                """.formatted(n.getMessage(), link.label(), frontendUrl, link.path(), space);
    }

    record Link(String path, String label) { }

    /** Même page que le lien de la notification dans l'application (notification-events.ts). */
    static Link link(EventType type) {
        return switch (type) {
            case ENROLLMENT_SUBMITTED, ENROLLMENT_IN_REVIEW -> new Link("/etudiant/dossier", "Voir mon dossier");
            case ENROLLMENT_INCOMPLETE -> new Link("/etudiant/dossier", "Corriger mon dossier");
            case ENROLLMENT_VALIDATED -> new Link("/etudiant/attestation", "Imprimer mon attestation");
            case ENROLLMENT_REJECTED -> new Link("/etudiant/dossier", "Voir le motif");
            case ENROLLMENT_MESSAGE -> new Link("/etudiant/dossier", "Lire le message");
            case DOCUMENT_REVIEWED -> new Link("/etudiant/pieces", "Voir mes pièces");
            case PAYMENT_CONFIRMED -> new Link("/etudiant/paiements", "Voir mes paiements");
            // Destinée à l'agent financier (scénario 4).
            case FINANCIAL_ALERT -> new Link("/agent/alertes", "Voir les alertes financières");
            case PAYMENT_FAILED -> new Link("/etudiant/paiements", "Réessayer le paiement");
            case RESULTS_PUBLISHED -> new Link("/etudiant/resultats", "Voir mes résultats");
            case ENROLLMENT_REMINDER -> new Link("/etudiant/dossier", "Compléter mon dossier");
            case AGENT_DIGEST -> new Link("/agent/inscriptions", "Ouvrir la file des demandes");
        };
    }
}
