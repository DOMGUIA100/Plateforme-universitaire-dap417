package cm.univ.paiements.common;

import java.security.Principal;
import java.util.Set;
import java.util.UUID;

/** Utilisateur authentifié : identité ({@code sub}), adresse et rôle du jeton RS256 du service Authentification. */
public record AppPrincipal(UUID userId, String email, Set<String> roles) implements Principal {
    @Override public String getName() { return userId.toString(); }

    public boolean hasRole(String role) { return roles != null && roles.contains(role); }

    public boolean hasAnyRole(String... wanted) {
        for (String role : wanted) if (hasRole(role)) return true;
        return false;
    }
}
