
package cm.univ.dap417.enrollment.config;

import cm.univ.dap417.enrollment.common.AppPrincipal;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.Set;
import java.util.UUID;

public class DemoHeaderAuthenticationFilter extends OncePerRequestFilter {
    @Override protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                               FilterChain chain) throws ServletException, IOException {
        String rawUserId = request.getHeader("X-Demo-User-Id");
        String rawRole = request.getHeader("X-Demo-Role");
        if (rawUserId != null && rawRole != null) {
            try {
                UUID id = UUID.fromString(rawUserId);
                String role = normalizeRole(rawRole);
                Set<String> allowed = Set.of("ROLE_STUDENT", "ROLE_INSCRIPTION_AGENT", "ROLE_FINANCE_AGENT", "ROLE_ACADEMIC_AGENT", "ROLE_ADMIN");
                if (allowed.contains(role)) {
                    AppPrincipal principal = new AppPrincipal(id, request.getHeader("X-Demo-Email"), Set.of(role));
                    var authorities = Set.of(new SimpleGrantedAuthority(role));
                    var auth = new UsernamePasswordAuthenticationToken(principal, "demo-only", authorities);
                    SecurityContextHolder.getContext().setAuthentication(auth);
                }
            } catch (IllegalArgumentException ignored) {
                // En mode démo, un identifiant invalide ne crée aucune authentification.
            }
        }
        chain.doFilter(request, response);
    }

    private String normalizeRole(String value) {
        String raw = value.trim().toUpperCase(java.util.Locale.ROOT);
        if (raw.startsWith("ROLE_")) raw = raw.substring(5);
        return switch (raw) {
            case "ETUDIANT", "STUDENT" -> "ROLE_STUDENT";
            case "AGENT_INSCRIPTION", "INSCRIPTION_AGENT" -> "ROLE_INSCRIPTION_AGENT";
            case "AGENT_FINANCIER", "FINANCE_AGENT" -> "ROLE_FINANCE_AGENT";
            case "AGENT_ACADEMIQUE", "ACADEMIC_AGENT" -> "ROLE_ACADEMIC_AGENT";
            case "ADMIN" -> "ROLE_ADMIN";
            default -> "ROLE_" + raw;
        };
    }
}
