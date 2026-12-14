
package cm.univ.dap417.enrollment.common;

import java.security.Principal;
import java.util.Set;
import java.util.UUID;

public record AppPrincipal(UUID userId, String email, Set<String> roles, String name) implements Principal {
    public AppPrincipal(UUID userId, String email, Set<String> roles) { this(userId, email, roles, null); }

    /** Nom affiché (claim « name » du jeton), à défaut l'adresse e-mail. */
    public String displayName() { return name != null && !name.isBlank() ? name : email; }

    @Override public String getName() { return userId.toString(); }
    public boolean hasRole(String role) {
        if (roles == null) return false;
        String normalized = role.startsWith("ROLE_") ? role : "ROLE_" + role;
        return roles.contains(normalized);
    }
    public boolean isStaff() {
        return hasRole("ROLE_INSCRIPTION_AGENT") || hasRole("ROLE_ADMIN");
    }
}
