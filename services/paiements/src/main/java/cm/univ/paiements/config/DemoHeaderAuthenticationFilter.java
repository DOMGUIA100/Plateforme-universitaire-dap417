
package cm.univ.paiements.config;

import cm.univ.paiements.common.AppPrincipal;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Locale;
import java.util.Set;
import java.util.UUID;

public class DemoHeaderAuthenticationFilter extends OncePerRequestFilter {

    private static final Set<String> ALLOWED_ROLES = Set.of(
            "ROLE_STUDENT",
            "ROLE_INSCRIPTION_AGENT",
            "ROLE_FINANCE_AGENT",
            "ROLE_ACADEMIC_AGENT",
            "ROLE_ADMIN"
    );

    @Override
    protected void doFilterInternal(
            HttpServletRequest request,
            HttpServletResponse response,
            FilterChain chain
    ) throws ServletException, IOException {

        String rawUserId = request.getHeader("X-Demo-User-Id");
        String rawRole = request.getHeader("X-Demo-Role");

        if (rawUserId != null && !rawUserId.isBlank()
                && rawRole != null && !rawRole.isBlank()) {

            try {
                UUID userId = UUID.fromString(rawUserId.trim());

                String role = rawRole.trim().toUpperCase(Locale.ROOT);

                if (!role.startsWith("ROLE_")) {
                    role = "ROLE_" + role;
                }

                if (ALLOWED_ROLES.contains(role)) {
                    AppPrincipal principal = new AppPrincipal(
                            userId,
                            request.getHeader("X-Demo-Email"),
                            Set.of(role)
                    );

                    var authorities = Set.of(
                            new SimpleGrantedAuthority(role)
                    );

                    var authentication =
                            new UsernamePasswordAuthenticationToken(
                                    principal,
                                    "demo-only",
                                    authorities
                            );

                    SecurityContextHolder.getContext()
                            .setAuthentication(authentication);
                }

            } catch (IllegalArgumentException ignored) {
                // Un identifiant utilisateur invalide ne crée aucune authentification.
            }
        }

        chain.doFilter(request, response);
    }
}
