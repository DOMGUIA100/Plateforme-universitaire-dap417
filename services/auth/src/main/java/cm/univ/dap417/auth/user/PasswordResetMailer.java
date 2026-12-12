package cm.univ.dap417.auth.user;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.mail.SimpleMailMessage;
import org.springframework.mail.javamail.JavaMailSender;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.TransactionalEventListener;

/**
 * Envoie le lien de réinitialisation une fois la transaction validée.
 * Un serveur de messagerie en panne n'empêche rien : l'utilisateur pourra redemander un lien.
 */
@Component
public class PasswordResetMailer {

    private static final Logger log = LoggerFactory.getLogger(PasswordResetMailer.class);

    private final JavaMailSender mail;
    private final String frontendUrl;
    private final String from;

    public PasswordResetMailer(JavaMailSender mail,
                               @Value("${auth.frontend-url:http://localhost:4200}") String frontendUrl,
                               @Value("${auth.mail-from:no-reply@univ.test}") String from) {
        this.mail = mail;
        this.frontendUrl = frontendUrl.replaceAll("/+$", "");
        this.from = from;
    }

    @TransactionalEventListener
    public void send(PasswordService.ResetLinkRequested event) {
        SimpleMailMessage message = new SimpleMailMessage();
        message.setFrom(from);
        message.setTo(event.email());
        message.setSubject("Réinitialisation de votre mot de passe");
        message.setText("""
                Bonjour %s,

                Vous avez demandé à réinitialiser votre mot de passe. Ouvrez ce lien pour en choisir un nouveau :
                %s/mot-de-passe/nouveau?token=%s

                Ce lien est valable %d minutes et ne peut servir qu'une fois.
                Si vous n'êtes pas à l'origine de cette demande, ignorez ce message : votre mot de passe ne change pas.
                """.formatted(event.firstName(), frontendUrl, event.token(), PasswordService.RESET_TTL.toMinutes()));
        try {
            mail.send(message);
        } catch (RuntimeException e) {
            log.warn("Envoi du lien de réinitialisation impossible : {}", e.getMessage());
        }
    }
}
