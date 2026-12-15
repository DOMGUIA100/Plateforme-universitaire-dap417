
package cm.univ.paiements.common;

import java.security.Principal;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

public record AppPrincipal(
        UUID userId,
        String email,
        Set<String> roles
) implements Principal {

    @Override
    public String getName() {
        return userId.toString();
    }

    public boolean hasRole(String role) {
        if (roles == null || role == null || role.isBlank()) {
            return false;
        }

        String normalized = role.trim().toUpperCase(Locale.ROOT);

        if (!normalized.startsWith("ROLE_")) {
            normalized = "ROLE_" + normalized;
        }

        return roles.stream()
                .filter(value -> value != null)
                .map(value -> value.trim().toUpperCase(Locale.ROOT))
                .anyMatch(normalized::equals);
    }

    public boolean isStaff() {
        return hasRole("FINANCE_AGENT")
                || hasRole("ADMIN");
    }
}
