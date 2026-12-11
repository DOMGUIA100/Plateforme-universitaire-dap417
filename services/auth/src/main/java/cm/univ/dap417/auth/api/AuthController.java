package cm.univ.dap417.auth.api;

import cm.univ.dap417.auth.api.Dtos.AuthResponse;
import cm.univ.dap417.auth.api.Dtos.LoginRequest;
import cm.univ.dap417.auth.api.Dtos.RegisterRequest;
import cm.univ.dap417.auth.api.Dtos.UserResponse;
import cm.univ.dap417.auth.token.TokenService;
import cm.univ.dap417.auth.user.UserAccount;
import cm.univ.dap417.auth.user.UserService;
import jakarta.validation.Valid;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;

import java.net.URI;
import java.util.UUID;

/** Inscription, connexion et utilisateur connecté (BF1 ; contrat : tag Auth). */
@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final UserService userService;
    private final TokenService tokenService;

    public AuthController(UserService userService, TokenService tokenService) {
        this.userService = userService;
        this.tokenService = tokenService;
    }

    /** 201 + JWT : l'étudiant est connecté dès la création de son compte. */
    @PostMapping("/register")
    public ResponseEntity<AuthResponse> register(@Valid @RequestBody RegisterRequest request) {
        UserAccount user = userService.register(request.email(), request.password(), request.firstName(),
                request.lastName());
        return ResponseEntity.created(URI.create("/api/auth/me")).body(tokenFor(user));
    }

    @PostMapping("/login")
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return tokenFor(userService.authenticate(request.email(), request.password()));
    }

    @GetMapping("/me")
    public UserResponse me(@AuthenticationPrincipal Jwt jwt) {
        return UserResponse.of(userService.current(UUID.fromString(jwt.getSubject())));
    }

    private AuthResponse tokenFor(UserAccount user) {
        TokenService.IssuedToken token = tokenService.issue(user);
        return new AuthResponse(token.value(), "Bearer", token.expiresInSeconds(), user.getRole(), user.getId());
    }
}
