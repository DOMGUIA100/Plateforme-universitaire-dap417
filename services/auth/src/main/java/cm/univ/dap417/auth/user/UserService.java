package cm.univ.dap417.auth.user;

import cm.univ.dap417.auth.error.ApiException;
import cm.univ.dap417.auth.error.FieldErrorItem;
import cm.univ.dap417.auth.web.CorrelationIdFilter;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.slf4j.MDC;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

/** Règles des comptes : inscription (BF1), connexion, gestion des rôles par l'administrateur (BF13, RG5). */
@Service
public class UserService {

    private static final Logger log = LoggerFactory.getLogger(UserService.class);

    /** BCrypt ne prend en compte que les 72 premiers octets du mot de passe. */
    static final int BCRYPT_MAX_BYTES = 72;

    private final UserAccountRepository users;
    private final RoleChangeRepository roleChanges;
    private final PasswordEncoder passwordEncoder;
    private final Clock clock;
    /** Haché factice : la connexion avec une adresse inconnue coûte autant qu'avec une adresse connue. */
    private final String dummyHash;

    public UserService(UserAccountRepository users, RoleChangeRepository roleChanges,
                       PasswordEncoder passwordEncoder, Clock clock) {
        this.users = users;
        this.roleChanges = roleChanges;
        this.passwordEncoder = passwordEncoder;
        this.clock = clock;
        this.dummyHash = passwordEncoder.encode(UUID.randomUUID().toString());
    }

    public static String normalizeEmail(String email) {
        return email == null ? null : email.trim().toLowerCase(Locale.ROOT);
    }

    /** Crée un compte étudiant. Les autres rôles ne sont attribués que par un administrateur. */
    @Transactional
    public UserAccount register(String email, String password, String firstName, String lastName) {
        if (password.getBytes(StandardCharsets.UTF_8).length > BCRYPT_MAX_BYTES) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR", "Certains champs sont invalides.",
                    List.of(new FieldErrorItem("password", "Le mot de passe est trop long (72 octets au plus).")));
        }
        String normalized = normalizeEmail(email);
        if (users.existsByEmail(normalized)) {
            throw new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_USED",
                    "Un compte existe déjà avec cette adresse e-mail.");
        }
        UserAccount account = new UserAccount(UUID.randomUUID(), normalized, passwordEncoder.encode(password),
                firstName.trim(), lastName.trim(), Role.STUDENT, clock.instant());
        UserAccount saved = users.saveAndFlush(account);
        log.info("Compte créé : {} (STUDENT)", saved.getId());
        return saved;
    }

    /** Vérifie les identifiants. Le refus est volontairement le même pour une adresse inconnue ou un mauvais mot de passe. */
    @Transactional(readOnly = true)
    public UserAccount authenticate(String email, String password) {
        var account = users.findByEmail(normalizeEmail(email));
        boolean matches = passwordEncoder.matches(password, account.map(UserAccount::getPasswordHash).orElse(dummyHash));
        if (account.isEmpty() || !matches || !account.get().isEnabled()) {
            log.info("Connexion refusée");
            throw badCredentials();
        }
        return account.get();
    }

    /** Compte du jeton présenté ; un compte supprimé ou désactivé ne peut plus rien lire. */
    @Transactional(readOnly = true)
    public UserAccount current(UUID userId) {
        return users.findById(userId).filter(UserAccount::isEnabled)
                .orElseThrow(() -> new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED",
                        "Authentification requise : connectez-vous pour continuer."));
    }

    @Transactional(readOnly = true)
    public Page<UserAccount> search(Role role, String text, Pageable pageable) {
        Specification<UserAccount> spec = Specification.where(UserAccountRepository.hasRole(role))
                .and(UserAccountRepository.matches(text));
        return users.findAll(spec, pageable);
    }

    /** Change le rôle d'un compte et trace le changement (RG5). Un administrateur ne change pas son propre rôle. */
    @Transactional
    public UserAccount changeRole(UUID userId, Role newRole, UUID adminId) {
        if (userId.equals(adminId)) {
            throw new ApiException(HttpStatus.UNPROCESSABLE_ENTITY, "CANNOT_CHANGE_OWN_ROLE",
                    "Vous ne pouvez pas modifier votre propre rôle : demandez-le à un autre administrateur.");
        }
        UserAccount account = users.findById(userId)
                .orElseThrow(() -> new ApiException(HttpStatus.NOT_FOUND, "USER_NOT_FOUND", "Ce compte n'existe pas."));
        Role oldRole = account.getRole();
        if (oldRole == newRole) {
            return account;
        }
        Instant now = clock.instant();
        account.changeRole(newRole, now);
        roleChanges.save(new RoleChange(userId, oldRole, newRole, adminId, now, MDC.get(CorrelationIdFilter.MDC_KEY)));
        log.info("Rôle modifié : compte {} {} -> {} par {}", userId, oldRole, newRole, adminId);
        return account;
    }

    private static ApiException badCredentials() {
        return new ApiException(HttpStatus.UNAUTHORIZED, "BAD_CREDENTIALS", "Adresse e-mail ou mot de passe incorrect.");
    }
}
