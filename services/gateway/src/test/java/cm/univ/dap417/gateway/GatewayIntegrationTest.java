package cm.univ.dap417.gateway;

import com.github.tomakehurst.wiremock.WireMockServer;
import com.github.tomakehurst.wiremock.core.WireMockConfiguration;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.JWKSet;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.AfterAll;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.reactive.AutoConfigureWebTestClient;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.web.reactive.server.WebTestClient;

import java.io.IOException;
import java.net.ServerSocket;
import java.time.Duration;
import java.time.Instant;
import java.util.Date;
import java.util.UUID;

import static com.github.tomakehurst.wiremock.client.WireMock.*;
import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;

/**
 * Gateway démarrée pour de vrai (port aléatoire) devant des services simulés par WireMock.
 * Paiements pointe vers un port fermé (service arrêté) et Notifications vers un nom de machine
 * inexistant (service non déployé). Chaque test cite le test du catalogue (§12.2) ou l'exigence couverte.
 */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT, properties = {
        "gateway.trust-forwarded-for=true",
        "gateway.rate-limit.requests-per-second=5",
        "gateway.rate-limit.burst=10",
        "gateway.rate-limit.login-per-minute=5"})
@AutoConfigureWebTestClient(timeout = "15s")
class GatewayIntegrationTest {

    static final WireMockServer services = new WireMockServer(WireMockConfiguration.options().dynamicPort());
    static final RSAKey key;
    static final RSAKey otherKey;

    static {
        try {
            key = new RSAKeyGenerator(2048).keyID("cle-test").generate();
            otherKey = new RSAKeyGenerator(2048).keyID("cle-test").generate();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
        services.start();
    }

    @DynamicPropertySource
    static void routes(DynamicPropertyRegistry registry) {
        String up = services.baseUrl();
        registry.add("JWT_JWK_SET_URI", () -> up + "/.well-known/jwks.json");
        registry.add("AUTH_SERVICE_URL", () -> up);
        registry.add("STUDENT_SERVICE_URL", () -> up);
        registry.add("ENROLLMENT_SERVICE_URL", () -> up);
        registry.add("RESULT_SERVICE_URL", () -> up);
        registry.add("PAYMENT_SERVICE_URL", () -> "http://127.0.0.1:" + closedPort());
        registry.add("NOTIFICATION_SERVICE_URL", () -> "http://notification-service.invalid:8086");
    }

    @AfterAll
    static void stop() {
        services.stop();
    }

    @Autowired WebTestClient client;

    @BeforeEach
    void stubs() {
        services.resetAll();
        services.stubFor(get("/.well-known/jwks.json").willReturn(okJson(new JWKSet(key.toPublicJWK()).toString())));
        services.stubFor(get("/actuator/health").willReturn(okJson("{\"status\":\"UP\"}")));
        services.stubFor(any(urlPathMatching("/api/.*")).willReturn(okJson("{\"ok\":true}")));
    }

    // ------------------------------------------------------------------ outils

    static int closedPort() {
        try (ServerSocket socket = new ServerSocket(0)) {
            return socket.getLocalPort();
        } catch (IOException e) {
            throw new IllegalStateException(e);
        }
    }

    static String token(RSAKey signingKey, String role, Instant expires, String issuer) {
        try {
            JWTClaimsSet claims = new JWTClaimsSet.Builder()
                    .subject(UUID.randomUUID().toString()).issuer(issuer).claim("role", role)
                    .claim("email", "test@univ.test")
                    .issueTime(Date.from(expires.minusSeconds(900))).expirationTime(Date.from(expires)).build();
            SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(signingKey.getKeyID()).build(),
                    claims);
            jwt.sign(new RSASSASigner(signingKey));
            return jwt.serialize();
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    static String token(String role) {
        return token(key, role, Instant.now().plusSeconds(900), "dap417-auth");
    }

    static String uniqueIp() {
        return "10.0." + (int) (Math.random() * 250) + "." + (int) (Math.random() * 250);
    }

    WebTestClient.ResponseSpec getWith(String path, String token) {
        WebTestClient.RequestHeadersSpec<?> request = client.get().uri(path).header("X-Forwarded-For", uniqueIp());
        if (token != null) {
            request = request.header(HttpHeaders.AUTHORIZATION, "Bearer " + token);
        }
        return request.exchange();
    }

    static void expectProblem(WebTestClient.ResponseSpec response, int status, String code) {
        response.expectStatus().isEqualTo(status)
                .expectHeader().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON)
                .expectBody()
                .jsonPath("$.title").isEqualTo(code)
                .jsonPath("$.status").isEqualTo(status)
                .jsonPath("$.detail").isNotEmpty()
                .jsonPath("$.path").isNotEmpty()
                .jsonPath("$.correlationId").isNotEmpty()
                .jsonPath("$.errors").isArray();
    }

    // ------------------------------------------------------------------ S01 : jeton

    @Test
    void s01SansJetonLaRequeteNAtteintPasLeService() {
        expectProblem(getWith("/api/students/me", null), 401, "UNAUTHORIZED");
        services.verify(0, getRequestedFor(urlPathEqualTo("/api/students/me")));
    }

    @Test
    void s01JetonSigneParUneAutreCle() {
        expectProblem(getWith("/api/students/me", token(otherKey, "STUDENT", Instant.now().plusSeconds(900),
                "dap417-auth")), 401, "UNAUTHORIZED");
        services.verify(0, getRequestedFor(urlPathEqualTo("/api/students/me")));
    }

    @Test
    void s01JetonExpire() {
        expectProblem(getWith("/api/students/me", token(key, "STUDENT", Instant.now().minusSeconds(600),
                "dap417-auth")), 401, "UNAUTHORIZED");
    }

    @Test
    void s01JetonDUnAutreEmetteur() {
        expectProblem(getWith("/api/students/me", token(key, "STUDENT", Instant.now().plusSeconds(900),
                "pirate")), 401, "UNAUTHORIZED");
    }

    @Test
    void jetonValideRequeteTransmiseAvecSonJetonEtSonIdentifiantDeCorrelation() {
        String jwt = token("STUDENT");
        client.get().uri("/api/students/me")
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + jwt)
                .header("X-Correlation-Id", "req-9f82a1c4")
                .header("X-Internal-Service-Token", "tentative-de-contournement")
                .header("X-User-Id", UUID.randomUUID().toString())
                .exchange()
                .expectStatus().isOk()
                .expectHeader().valueEquals("X-Correlation-Id", "req-9f82a1c4")
                .expectBody().jsonPath("$.ok").isEqualTo(true);

        services.verify(getRequestedFor(urlPathEqualTo("/api/students/me"))
                .withHeader(HttpHeaders.AUTHORIZATION, equalTo("Bearer " + jwt))
                .withHeader("X-Correlation-Id", equalTo("req-9f82a1c4"))
                .withoutHeader("X-Internal-Service-Token")
                .withoutHeader("X-User-Id"));
    }

    @Test
    void identifiantDeCorrelationCreeSiAbsent() {
        getWith("/api/students/me", token("STUDENT")).expectStatus().isOk()
                .expectHeader().value("X-Correlation-Id", matchesPattern("[0-9a-f-]{36}"));
        services.verify(getRequestedFor(urlPathEqualTo("/api/students/me"))
                .withHeader("X-Correlation-Id", matching("[0-9a-f-]{36}")));
    }

    // ------------------------------------------------------------------ routes publiques

    @Test
    void routesPubliquesSansJeton() {
        client.post().uri("/api/auth/login").header("X-Forwarded-For", uniqueIp())
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange().expectStatus().isOk();
        client.post().uri("/api/auth/register").header("X-Forwarded-For", uniqueIp())
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange().expectStatus().isOk();
        getWith("/api/formations", null).expectStatus().isOk();
        client.post().uri("/api/payments/callback").header("X-Forwarded-For", uniqueIp())
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange()
                // Paiements est arrêté dans ce test : la route est bien publique (503 et non 401).
                .expectStatus().isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
    }

    @Test
    void unJetonExpireNEmpechePasDeSeReconnecter() {
        client.post().uri("/api/auth/login").header("X-Forwarded-For", uniqueIp())
                .header(HttpHeaders.AUTHORIZATION, "Bearer " + token(key, "STUDENT", Instant.now().minusSeconds(600),
                        "dap417-auth"))
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange().expectStatus().isOk();
    }

    @Test
    void seulLeCatalogueDesFormationsEstPublic() {
        expectProblem(getWith("/api/formations/" + UUID.randomUUID(), null), 401, "UNAUTHORIZED");
        expectProblem(client.post().uri("/api/formations").header("X-Forwarded-For", uniqueIp())
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange(), 401, "UNAUTHORIZED");
    }

    // ------------------------------------------------------------------ S04 : /internal/

    @Test
    void s04RouteInterneRefuseeMemeAvecUnJetonAdmin() {
        String admin = token("ADMIN");
        for (String path : new String[]{
                "/api/payments/internal/by-enrollment/" + UUID.randomUUID(),
                "/api/students/internal/" + UUID.randomUUID() + "/compliance",
                "/api/notifications/internal",
                "/api/students/%69nternal/x",
                "/api/students/%2569nternal/x",
                "/api/students/INTERNAL/x",
                "/api/students/internal;x=1/x",
                "/api/students//internal//x"}) {
            expectProblem(client.get().uri(java.net.URI.create(path)).header(HttpHeaders.AUTHORIZATION, "Bearer " + admin)
                    .header("X-Forwarded-For", uniqueIp()).exchange(), 403, "INTERNAL_ROUTE");
        }
        expectProblem(getWith("/api/payments/internal/flag-rejected-enrollment", null), 403, "INTERNAL_ROUTE");
        services.verify(0, anyRequestedFor(urlPathMatching(".*(?i)nternal.*")));
    }

    @Test
    void unCheminQuiContientInternalDansUnMotNEstPasBloque() {
        getWith("/api/students/internals-guide", token("STUDENT")).expectStatus().isOk();
    }

    // ------------------------------------------------------------------ erreurs des services et pannes (§10)

    @Test
    void lesErreursDesServicesSontTransmisesTellesQuelles() {
        services.stubFor(post("/api/enrollments").willReturn(aResponse().withStatus(409)
                .withHeader("Content-Type", "application/problem+json")
                .withBody("{\"title\":\"ENROLLMENT_ALREADY_ACTIVE\",\"status\":409}")));
        client.post().uri("/api/enrollments").header(HttpHeaders.AUTHORIZATION, "Bearer " + token("STUDENT"))
                .header("X-Forwarded-For", uniqueIp()).contentType(MediaType.APPLICATION_JSON).bodyValue("{}")
                .exchange()
                .expectStatus().isEqualTo(409)
                .expectBody().jsonPath("$.title").isEqualTo("ENROLLMENT_ALREADY_ACTIVE");
    }

    @Test
    void serviceArreteDonne503EnNommantLeService() {
        WebTestClient.ResponseSpec response = getWith("/api/payments/my", token("STUDENT"));
        expectProblem(response, 503, "SERVICE_UNAVAILABLE");
        getWith("/api/payments/my", token("STUDENT")).expectBody()
                .jsonPath("$.detail").value(containsString("Paiements"));
    }

    @Test
    void serviceNonDeployeDonne503() {
        WebTestClient.ResponseSpec response = getWith("/api/notifications/my", token("STUDENT"));
        expectProblem(response, 503, "SERVICE_UNAVAILABLE");
    }

    @Test
    void serviceTropLentCoupeA3SecondesAvec503() {
        services.stubFor(get(urlPathEqualTo("/api/results/my"))
                .willReturn(okJson("{}").withFixedDelay(6000)));
        long start = System.nanoTime();
        getWith("/api/results/my", token("STUDENT")).expectStatus().isEqualTo(503)
                .expectBody().jsonPath("$.title").isEqualTo("SERVICE_UNAVAILABLE")
                .jsonPath("$.detail").value(containsString("Résultats"));
        long elapsedMs = (System.nanoTime() - start) / 1_000_000;
        assertThat(elapsedMs).isBetween(2_900L, 4_500L);
    }

    @Test
    void routeInconnue() {
        expectProblem(getWith("/api/inconnu", token("STUDENT")), 404, "NOT_FOUND");
    }

    // ------------------------------------------------------------------ limitation de débit (§9, 429)

    @Test
    void limiteDeDebitParUtilisateur() {
        String jwt = token("STUDENT");
        int limited = 0;
        String retryAfter = null;
        for (int i = 0; i < 25; i++) {
            var result = getWith("/api/students/me", jwt).returnResult(String.class);
            if (result.getStatus().value() == 429) {
                limited++;
                retryAfter = result.getResponseHeaders().getFirst(HttpHeaders.RETRY_AFTER);
                assertThat(result.getResponseHeaders().getContentType()).isEqualTo(MediaType.APPLICATION_PROBLEM_JSON);
            }
        }
        assertThat(limited).isPositive();
        assertThat(retryAfter).isNotNull();
        // Un autre utilisateur n'est pas pénalisé.
        getWith("/api/students/me", token("STUDENT")).expectStatus().isOk();
    }

    @Test
    void limiteDesConnexionsParAdresseIp() {
        String ip = uniqueIp();
        for (int i = 0; i < 5; i++) {
            client.post().uri("/api/auth/login").header("X-Forwarded-For", ip)
                    .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange().expectStatus().isOk();
        }
        expectProblem(client.post().uri("/api/auth/login").header("X-Forwarded-For", ip)
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange(), 429, "TOO_MANY_REQUESTS");
        client.post().uri("/api/auth/login").header("X-Forwarded-For", ip)
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange()
                .expectHeader().exists(HttpHeaders.RETRY_AFTER);
        // Une autre adresse peut toujours se connecter.
        client.post().uri("/api/auth/login").header("X-Forwarded-For", uniqueIp())
                .contentType(MediaType.APPLICATION_JSON).bodyValue("{}").exchange().expectStatus().isOk();
    }

    // ------------------------------------------------------------------ santé des services (BF13)

    @Test
    void santeDesServicesPourLAdministrateur() {
        getWith("/api/admin/services/health", token("ADMIN"))
                .expectStatus().isOk()
                .expectBody()
                .jsonPath("$.checkedAt").isNotEmpty()
                .jsonPath("$.services.length()").isEqualTo(6)
                .jsonPath("$.services[0].name").isEqualTo("auth-service")
                .jsonPath("$.services[0].label").isEqualTo("Authentification")
                .jsonPath("$.services[0].status").isEqualTo("UP")
                .jsonPath("$.services[0].latencyMs").isNumber()
                .jsonPath("$.services[3].name").isEqualTo("payment-service")
                .jsonPath("$.services[3].status").isEqualTo("DOWN")
                .jsonPath("$.services[3].latencyMs").isEmpty()
                .jsonPath("$.services[5].status").isEqualTo("DOWN");
    }

    @Test
    void santeDesServicesLatenceNullePresenteDansLeJson() {
        String body = getWith("/api/admin/services/health", token("ADMIN")).returnResult(String.class)
                .getResponseBody().blockLast(Duration.ofSeconds(10));
        assertThat(body).contains("\"latencyMs\":null");
    }

    @Test
    void s02SanteReserveeALAdministrateur() {
        expectProblem(getWith("/api/admin/services/health", token("STUDENT")), 403, "FORBIDDEN");
        expectProblem(getWith("/api/admin/services/health", null), 401, "UNAUTHORIZED");
    }

    @Test
    void santeDeLaGatewaySansJeton() {
        getWith("/actuator/health", null).expectStatus().isOk().expectBody().jsonPath("$.status").isEqualTo("UP");
    }

    // ------------------------------------------------------------------ CORS (§9, barrière 5)

    @org.springframework.boot.test.web.server.LocalServerPort
    int port;

    /** Client HTTP standard de Java : il envoie l'en-tête Host, comme un navigateur (le client de test l'omet sur OPTIONS). */
    java.net.http.HttpResponse<String> preflight(String origin) throws Exception {
        var request = java.net.http.HttpRequest.newBuilder(java.net.URI.create("http://localhost:" + port + "/api/students/me"))
                .method("OPTIONS", java.net.http.HttpRequest.BodyPublishers.noBody())
                .header("Origin", origin)
                .header("Access-Control-Request-Method", "GET")
                .header("Access-Control-Request-Headers", "authorization")
                .build();
        return java.net.http.HttpClient.newHttpClient().send(request, java.net.http.HttpResponse.BodyHandlers.ofString());
    }

    @Test
    void corsAutoriseLInterfaceSeulement() throws Exception {
        var allowed = preflight("http://localhost:4200");
        assertThat(allowed.statusCode()).isEqualTo(200);
        assertThat(allowed.headers().firstValue("Access-Control-Allow-Origin")).contains("http://localhost:4200");

        var refused = preflight("https://site-pirate.test");
        assertThat(refused.statusCode()).isEqualTo(403);
        assertThat(refused.headers().firstValue("Access-Control-Allow-Origin")).isEmpty();
    }
}
