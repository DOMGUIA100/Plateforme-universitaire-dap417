package cm.univ.dap417.auth.user;

import cm.univ.dap417.auth.error.ApiException;
import cm.univ.dap417.auth.error.FieldErrorItem;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.security.SecureRandom;
import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.HexFormat;
import java.util.List;
import java.util.UUID;

/**
 * Mot de passe : changement par l'utilisateur connecté, et réinitialisation par lien envoyé par e-mail.
 * La demande de lien répond toujours de la même façon : elle ne révèle pas si une adresse a un compte.
 */
@Service
public class PasswordService {

    private static final Logger log = LoggerFactory.getLogger(PasswordService.class);

    /** Durée de validité du lien de réinitialisation. */
    public static final Duration RESET_TTL = Duration.ofMinutes(30);

    private final UserAccountRepository users;
    private final PasswordResetTokenRepository tokens;
    private final PasswordEncoder passwordEncoder;
    private final ApplicationEventPublisher events;
    private final Clock clock;
    private final SecureRandom random = new SecureRandom();

    public PasswordService(UserAccountRepository users, PasswordResetTokenRepository tokens,
                           PasswordEncoder passwordEncoder, ApplicationEventPublisher events, Clock clock) {
        this.users = users;
        this.tokens = tokens;
        this.passwordEncoder = passwordEncoder;
        this.events = events;
        this.clock = clock;
    }

    /** Lien de réinitialisation à envoyer après validation de la transaction. */
    public record ResetLinkRequested(String email, String firstName, String token) {
        @Override
        public String toString() {
            return "ResetLinkRequested[email=" + email + "]";
        }
    }

    @Transactional
    public void change(UUID userId, String currentPassword, String newPassword) {
        UserAccount account = users.findById(userId).filter(UserAccount::isEnabled)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                        "Authentification requise : connectez-vous pour continuer."));
        if (!passwordEncoder.matches(currentPassword, account.getPasswordHash())) {
            throw invalidField("currentPassword", "Le mot de passe actuel est incorrect.");
        }
        checkLength(newPassword);
        if (passwordEncoder.matches(newPassword, account.getPasswordHash())) {
            throw invalidField("newPassword", "Choisissez un mot de passe différent de l'actuel.");
        }
        account.changePassword(passwordEncoder.encode(newPassword), clock.instant());
        log.info("Mot de passe changé : {}", userId);
    }

    @Transactional
    public void requestReset(String email) {
        users.findByEmail(UserService.normalizeEmail(email)).filter(UserAccount::isEnabled).ifPresentOrElse(account -> {
            tokens.deleteUnusedByUserId(account.getId());
            byte[] raw = new byte[32];
            random.nextBytes(raw);
            String token = Base64.getUrlEncoder().withoutPadding().encodeToString(raw);
            Instant now = clock.instant();
            tokens.save(new PasswordResetToken(account.getId(), sha256(token), now.plus(RESET_TTL), now));
            events.publishEvent(new ResetLinkRequested(account.getEmail(), account.getFirstName(), token));
            log.info("Lien de réinitialisation demandé : {}", account.getId());
        }, () -> log.info("Lien de réinitialisation demandé pour une adresse sans compte actif"));
    }

    @Transactional
    public void reset(String token, String newPassword) {
        Instant now = clock.instant();
        PasswordResetToken stored = tokens.findByTokenHash(sha256(token == null ? "" : token))
                .filter(candidate -> candidate.usableAt(now))
                .orElseThrow(() -> new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_RESET_TOKEN",
                        "Ce lien n'est plus valable (déjà utilisé ou expiré). Demandez un nouveau lien."));
        checkLength(newPassword);
        UserAccount account = users.findById(stored.getUserId()).filter(UserAccount::isEnabled)
                .orElseThrow(() -> new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "INVALID_RESET_TOKEN",
                        "Ce lien n'est plus valable (déjà utilisé ou expiré). Demandez un nouveau lien."));
        account.changePassword(passwordEncoder.encode(newPassword), now);
        stored.markUsed(now);
        log.info("Mot de passe réinitialisé : {}", account.getId());
    }

    private static void checkLength(String password) {
        if (password.getBytes(StandardCharsets.UTF_8).length > UserService.BCRYPT_MAX_BYTES) {
            throw invalidField("newPassword", "Le mot de passe est trop long (72 octets au plus).");
        }
    }

    private static ApiException invalidField(String field, String message) {
        return new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR", "Certains champs sont invalides.",
                List.of(new FieldErrorItem(field, message)));
    }

    static String sha256(String value) {
        try {
            byte[] hash = MessageDigest.getInstance("SHA-256").digest(value.getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(hash);
        } catch (NoSuchAlgorithmException e) {
            throw new IllegalStateException(e);
        }
    }
}
