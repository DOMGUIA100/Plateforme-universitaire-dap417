package cm.univ.dap417.gateway.web;

import org.junit.jupiter.api.Test;

import java.util.concurrent.atomic.AtomicLong;

import static org.assertj.core.api.Assertions.assertThat;

class GatewayUnitTest {

    @Test
    void cheminsInternesDetectesMemeDeguises() {
        assertThat(InternalPathFilter.isInternal("/api/payments/internal/by-enrollment/1")).isTrue();
        assertThat(InternalPathFilter.isInternal("/api/notifications/internal")).isTrue();
        assertThat(InternalPathFilter.isInternal("/api/students/%69nternal/x")).isTrue();
        assertThat(InternalPathFilter.isInternal("/api/students/%2569nternal/x")).isTrue();
        assertThat(InternalPathFilter.isInternal("/api/students/InTeRnAl/x")).isTrue();
        assertThat(InternalPathFilter.isInternal("/api/students/internal;v=1/x")).isTrue();
        assertThat(InternalPathFilter.isInternal("/api/students//internal/x")).isTrue();
        assertThat(InternalPathFilter.isInternal("/api/students/%E0%A4%A/x")).isTrue(); // encodage invalide
    }

    @Test
    void cheminsOrdinairesNonBloques() {
        assertThat(InternalPathFilter.isInternal("/api/students/me")).isFalse();
        assertThat(InternalPathFilter.isInternal("/api/students/internals-guide")).isFalse();
        assertThat(InternalPathFilter.isInternal("/api/international/x")).isFalse();
        assertThat(InternalPathFilter.isInternal(null)).isFalse();
    }

    @Test
    void seauAJetonsRafalePuisAttente() {
        AtomicLong now = new AtomicLong(0);
        TokenBucketLimiter limiter = new TokenBucketLimiter(3, 1, now::get);

        assertThat(limiter.tryAcquire("a")).isZero();
        assertThat(limiter.tryAcquire("a")).isZero();
        assertThat(limiter.tryAcquire("a")).isZero();
        assertThat(limiter.tryAcquire("a")).isEqualTo(1); // rafale épuisée : 1 s d'attente
        assertThat(limiter.tryAcquire("b")).isZero();     // autre clé, autre seau

        now.addAndGet(1_000_000_000L);                    // une seconde plus tard : un jeton de plus
        assertThat(limiter.tryAcquire("a")).isZero();
        assertThat(limiter.tryAcquire("a")).isEqualTo(1);
    }

    @Test
    void limiteParMinuteRetryAfterEnSecondes() {
        AtomicLong now = new AtomicLong(0);
        TokenBucketLimiter limiter = new TokenBucketLimiter(10, 10 / 60d, now::get);
        for (int i = 0; i < 10; i++) {
            assertThat(limiter.tryAcquire("ip")).isZero();
        }
        assertThat(limiter.tryAcquire("ip")).isEqualTo(6); // un jeton toutes les 6 s
    }
}
