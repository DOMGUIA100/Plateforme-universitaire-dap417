package cm.univ.dap417.auth.user;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.util.Locale;
import java.util.UUID;

/**
 * Premier administrateur de la plateforme, à partir de AUTH_ADMIN_EMAIL et AUTH_ADMIN_PASSWORD.
 * <ul>
 *   <li>Créé seulement s'il n'existe encore aucun administrateur : un redémarrage ne change rien,
 *       et le mot de passe modifié ensuite par l'administrateur n'est jamais écrasé.</li>
 *   <li>Si l'adresse correspond déjà à un compte, ce compte devient administrateur (son mot de passe
 *       reste le sien).</li>
 *   <li>Sans configuration, rien n'est créé : un avertissement l'indique.</li>
 * </ul>
 * Il n'existe plus de comptes de démonstration : les autres comptes se créent par l'inscription,
 * et l'administrateur attribue les rôles d'agent.
 */
@Component
public class InitialAdmin implements ApplicationRunner {

    static final int MIN_PASSWORD_LENGTH = 12;
    private static final int BCRYPT_MAX_BYTES = 72;
    private static final Logger log = LoggerFactory.getLogger(InitialAdmin.class);

    private final UserAccountRepository users;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final String email;
    private final String password;
    private final String firstName;
    private final String lastName;

    public InitialAdmin(UserAccountRepository users, PasswordEncoder passwordEncoder, Clock clock,
                        @Value("${auth.initial-admin.email:}") String email,
                        @Value("${auth.initial-admin.password:}") String password,
                        @Value("${auth.initial-admin.first-name:Administrateur}") String firstName,
                        @Value("${auth.initial-admin.last-name:PLATEFORME}") String lastName) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.email = email == null ? "" : email.trim().toLowerCase(Locale.ROOT);
        this.password = password == null ? "" : password;
        this.firstName = firstName;
        this.lastName = lastName;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        if (users.existsByRole(Role.ADMIN)) {
            return;
        }
        if (email.isEmpty() || password.isEmpty()) {
            log.warn("Aucun administrateur : définissez AUTH_ADMIN_EMAIL et AUTH_ADMIN_PASSWORD pour le créer.");
            return;
        }
        var existing = users.findByEmail(email);
        if (existing.isPresent()) {
            existing.get().changeRole(Role.ADMIN, clock.instant());
            log.info("Le compte {} devient le premier administrateur.", email);
            return;
        }
        if (password.length() < MIN_PASSWORD_LENGTH
                || password.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_BYTES) {
            throw new IllegalStateException("AUTH_ADMIN_PASSWORD doit contenir au moins " + MIN_PASSWORD_LENGTH
                    + " caractères (72 octets au plus).");
        }
        users.save(new UserAccount(UUID.randomUUID(), email, passwordEncoder.encode(password), firstName, lastName,
                Role.ADMIN, clock.instant()));
        log.info("Premier administrateur créé : {}.", email);
    }
}
