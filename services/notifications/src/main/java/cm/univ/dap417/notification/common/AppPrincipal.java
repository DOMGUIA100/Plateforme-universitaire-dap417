package cm.univ.dap417.notification.common;

import java.security.Principal;
import java.util.Set;
import java.util.UUID;

/** Utilisateur authentifié : identité ({@code sub}) et rôle du jeton RS256 du service Authentification. */
public record AppPrincipal(UUID userId, String email, Set<String> roles) implements Principal {
    @Override public String getName() { return userId.toString(); }
}
