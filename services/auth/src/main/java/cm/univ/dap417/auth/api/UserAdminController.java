package cm.univ.dap417.auth.api;

import cm.univ.dap417.auth.api.Dtos.RoleChangeRequest;
import cm.univ.dap417.auth.api.Dtos.UserResponse;
import cm.univ.dap417.auth.user.Role;
import cm.univ.dap417.auth.user.UserService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.Size;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.data.web.PagedModel;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.util.UUID;

/** Gestion des comptes par l'administrateur (BF13). Rôle ADMIN vérifié ici, pas seulement à la Gateway (§9). */
@RestController
@RequestMapping("/api/auth/users")
@PreAuthorize("hasRole('ADMIN')")
public class UserAdminController {

    /** Tri fixe : le client ne choisit pas la colonne de tri (pas d'erreur sur une propriété inconnue). */
    private static final Sort ORDER = Sort.by("lastName", "firstName", "email");

    private final UserService userService;

    public UserAdminController(UserService userService) {
        this.userService = userService;
    }

    @GetMapping
    public PagedModel<UserResponse> list(
            @RequestParam(defaultValue = "0") @Min(value = 0, message = "La page commence à 0.") int page,
            @RequestParam(defaultValue = "20") @Min(value = 1, message = "La taille doit être comprise entre 1 et 100.")
            @Max(value = 100, message = "La taille doit être comprise entre 1 et 100.") int size,
            @RequestParam(required = false) Role role,
            @RequestParam(required = false) @Size(max = 100, message = "Recherche trop longue (100 caractères au plus).") String q) {
        return new PagedModel<>(userService.search(role, q, PageRequest.of(page, size, ORDER)).map(UserResponse::of));
    }

    @PatchMapping("/{userId}/role")
    public UserResponse changeRole(@PathVariable UUID userId, @Valid @RequestBody RoleChangeRequest request,
                                   @AuthenticationPrincipal Jwt admin) {
        return UserResponse.of(userService.changeRole(userId, request.role(), UUID.fromString(admin.getSubject())));
    }
}
