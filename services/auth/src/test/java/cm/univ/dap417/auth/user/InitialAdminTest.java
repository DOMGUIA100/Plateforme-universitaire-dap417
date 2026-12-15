package cm.univ.dap417.auth.user;

import org.junit.jupiter.api.Test;
import org.springframework.security.crypto.password.NoOpPasswordEncoder;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.Optional;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

class InitialAdminTest {

    private final UserAccountRepository users = mock(UserAccountRepository.class);
    private final Clock clock = Clock.fixed(Instant.parse("2026-12-15T10:00:00Z"), ZoneOffset.UTC);

    private InitialAdmin admin(String email, String password) {
        return new InitialAdmin(users, NoOpPasswordEncoder.getInstance(), clock, email, password,
                "Rodrigue", "DZUKAM");
    }

    @Test
    void creeLePremierAdministrateurAvecLAdresseNormalisee() {
        when(users.existsByRole(Role.ADMIN)).thenReturn(false);
        when(users.findByEmail("admin@exemple.cm")).thenReturn(Optional.empty());
        admin("  Admin@Exemple.cm ", "Un-mot-de-passe-solide-2026").run(null);
        verify(users).save(org.mockito.ArgumentMatchers.argThat(account ->
                account.getEmail().equals("admin@exemple.cm") && account.getRole() == Role.ADMIN
                        && account.getFirstName().equals("Rodrigue")));
    }

    @Test
    void neFaitRienSiUnAdministrateurExisteDeja() {
        when(users.existsByRole(Role.ADMIN)).thenReturn(true);
        admin("admin@exemple.cm", "Un-mot-de-passe-solide-2026").run(null);
        verify(users, never()).save(any());
        verify(users, never()).findByEmail(any());
    }

    @Test
    void sansConfigurationRienNestCree() {
        when(users.existsByRole(Role.ADMIN)).thenReturn(false);
        admin("", "").run(null);
        verify(users, never()).save(any());
    }

    @Test
    void unCompteExistantDevientAdministrateurSansChangerSonMotDePasse() {
        UserAccount student = new UserAccount(UUID.randomUUID(), "admin@exemple.cm", "hash-a-lui",
                "Rodrigue", "DZUKAM", Role.STUDENT, clock.instant());
        when(users.existsByRole(Role.ADMIN)).thenReturn(false);
        when(users.findByEmail("admin@exemple.cm")).thenReturn(Optional.of(student));
        admin("admin@exemple.cm", "Un-mot-de-passe-solide-2026").run(null);
        assertThat(student.getRole()).isEqualTo(Role.ADMIN);
        assertThat(student.getPasswordHash()).isEqualTo("hash-a-lui");
        verify(users, never()).save(any());
    }

    @Test
    void refuseUnMotDePasseTropCourt() {
        when(users.existsByRole(Role.ADMIN)).thenReturn(false);
        when(users.findByEmail("admin@exemple.cm")).thenReturn(Optional.empty());
        assertThatThrownBy(() -> admin("admin@exemple.cm", "court").run(null))
                .isInstanceOf(IllegalStateException.class)
                .hasMessageContaining("12 caractères");
    }
}
