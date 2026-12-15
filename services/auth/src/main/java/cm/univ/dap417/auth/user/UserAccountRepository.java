package cm.univ.dap417.auth.user;

import org.springframework.data.jpa.domain.Specification;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;

import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

public interface UserAccountRepository extends JpaRepository<UserAccount, UUID>, JpaSpecificationExecutor<UserAccount> {

    Optional<UserAccount> findByEmail(String email);

    boolean existsByEmail(String email);

    boolean existsByRole(Role role);

    static Specification<UserAccount> hasRole(Role role) {
        return (root, query, cb) -> role == null ? null : cb.equal(root.get("role"), role);
    }

    /** Recherche sans casse dans l'e-mail, le prénom ou le nom ; les jokers SQL saisis sont neutralisés. */
    static Specification<UserAccount> matches(String text) {
        if (text == null || text.isBlank()) {
            return (root, query, cb) -> null;
        }
        String escaped = text.trim().toLowerCase(Locale.ROOT)
                .replace("!", "!!").replace("%", "!%").replace("_", "!_");
        String pattern = "%" + escaped + "%";
        return (root, query, cb) -> cb.or(
                cb.like(cb.lower(root.get("email")), pattern, '!'),
                cb.like(cb.lower(root.get("firstName")), pattern, '!'),
                cb.like(cb.lower(root.get("lastName")), pattern, '!'));
    }
}
