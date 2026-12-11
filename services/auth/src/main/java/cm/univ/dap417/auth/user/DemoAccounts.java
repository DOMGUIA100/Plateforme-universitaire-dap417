package cm.univ.dap417.auth.user;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.util.List;
import java.util.UUID;

/**
 * Comptes de test, un par rôle (cahier §13.3 : « README + comptes de test fournis »).
 * Activés par AUTH_DEMO_ACCOUNTS=true, jamais en production. Créés seulement s'ils n'existent pas.
 * Les identifiants sont ceux des exemples du contrat d'API et de l'interface.
 */
@Component
@ConditionalOnProperty(name = "auth.demo-accounts.enabled", havingValue = "true")
public class DemoAccounts implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(DemoAccounts.class);

    record Demo(String id, String email, String firstName, String lastName, Role role) {
    }

    static final List<Demo> ACCOUNTS = List.of(
            new Demo("5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f", "amina.manga@univ.test", "Amina", "MANGA", Role.STUDENT),
            new Demo("0c4a2e1f-8b7d-4c6e-a5f4-3e2d1c0b9a87", "agent.inscriptions@univ.test", "Paul", "NDONGO", Role.INSCRIPTION_AGENT),
            new Demo("6d5c4b3a-2918-4f7e-8d6c-5b4a39281706", "agent.finances@univ.test", "Brigitte", "EBOGO", Role.FINANCE_AGENT),
            new Demo("7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918", "agent.scolarite@univ.test", "Jean", "ATANGANA", Role.ACADEMIC_AGENT),
            new Demo("8f7e6d5c-4b3a-4291-a08f-7e6d5c4b3a29", "admin@univ.test", "Administrateur", "PLATEFORME", Role.ADMIN));

    private final UserAccountRepository users;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    private final String password;

    public DemoAccounts(UserAccountRepository users, PasswordEncoder passwordEncoder, Clock clock,
                        @Value("${auth.demo-accounts.password}") String password) {
        this.users = users;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.password = password;
    }

    @Override
    @Transactional
    public void run(ApplicationArguments args) {
        String hash = passwordEncoder.encode(password);
        int created = 0;
        for (Demo demo : ACCOUNTS) {
            UUID id = UUID.fromString(demo.id());
            if (users.existsById(id) || users.existsByEmail(demo.email())) {
                continue;
            }
            users.save(new UserAccount(id, demo.email(), hash, demo.firstName(), demo.lastName(), demo.role(),
                    clock.instant()));
            created++;
        }
        log.warn("Comptes de démonstration actifs ({} créé(s)) : à désactiver en production (AUTH_DEMO_ACCOUNTS=false).",
                created);
    }
}
