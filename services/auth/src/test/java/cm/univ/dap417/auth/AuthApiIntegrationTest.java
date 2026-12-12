package cm.univ.dap417.auth;

import cm.univ.dap417.auth.token.RsaKeyProvider;
import cm.univ.dap417.auth.user.Role;
import cm.univ.dap417.auth.user.RoleChangeRepository;
import cm.univ.dap417.auth.user.UserAccountRepository;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.nimbusds.jose.JWSAlgorithm;
import com.nimbusds.jose.JWSHeader;
import com.nimbusds.jose.crypto.MACSigner;
import com.nimbusds.jose.crypto.RSASSASigner;
import com.nimbusds.jose.jwk.RSAKey;
import com.nimbusds.jose.jwk.gen.RSAKeyGenerator;
import com.nimbusds.jwt.JWTClaimsSet;
import com.nimbusds.jwt.SignedJWT;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.testcontainers.service.connection.ServiceConnection;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.Base64;
import java.util.Date;
import java.util.Map;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Service Authentification contre un vrai PostgreSQL 16 (Testcontainers) et les migrations Flyway.
 * Chaque test cite l'exigence ou le test du catalogue (cahier §12.2) qu'il couvre.
 */
@SpringBootTest(properties = {"auth.demo-accounts.enabled=true", "auth.demo-accounts.password=Demo2026!"})
@AutoConfigureMockMvc
@Testcontainers
class AuthApiIntegrationTest {

    @Container
    @ServiceConnection
    static PostgreSQLContainer<?> postgres = new PostgreSQLContainer<>("postgres:16");

    static final String ADMIN_ID = "8f7e6d5c-4b3a-4291-a08f-7e6d5c4b3a29";

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper json;
    @Autowired UserAccountRepository users;
    @Autowired RoleChangeRepository roleChanges;
    @Autowired RsaKeyProvider keys;
    /** Messagerie simulée : le lien envoyé est relu dans le message. */
    @org.springframework.test.context.bean.override.mockito.MockitoBean
    org.springframework.mail.javamail.JavaMailSender mail;

    // ------------------------------------------------------------------ outils

    static String uniqueEmail() {
        return "etu-" + UUID.randomUUID().toString().substring(0, 8) + "@univ.test";
    }

    ResultActions register(Object body) throws Exception {
        return mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(body)));
    }

    ResultActions login(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("email", email, "password", password))));
    }

    JsonNode body(ResultActions result) throws Exception {
        return json.readTree(result.andReturn().getResponse().getContentAsString(StandardCharsets.UTF_8));
    }

    String tokenOf(ResultActions result) throws Exception {
        return body(result).get("accessToken").asText();
    }

    String newStudentToken() throws Exception {
        return tokenOf(register(Map.of("email", uniqueEmail(), "password", "Motdepasse2026!",
                "firstName", "Amina", "lastName", "MANGA")).andExpect(status().isCreated()));
    }

    String adminToken() throws Exception {
        return tokenOf(login("admin@univ.test", "Demo2026!").andExpect(status().isOk()));
    }

    static String bearer(String token) {
        return "Bearer " + token;
    }

    /** Toute erreur respecte le schéma Problem du contrat (N4). */
    static void assertProblem(ResultActions result, int status, String code) throws Exception {
        result.andExpect(status().is(status))
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_PROBLEM_JSON))
                .andExpect(jsonPath("$.title").value(code))
                .andExpect(jsonPath("$.status").value(status))
                .andExpect(jsonPath("$.detail").isString())
                .andExpect(jsonPath("$.path").isString())
                .andExpect(jsonPath("$.correlationId").isNotEmpty())
                .andExpect(jsonPath("$.errors").isArray())
                .andExpect(jsonPath("$.trace").doesNotExist())
                .andExpect(jsonPath("$.exception").doesNotExist());
    }

    // ------------------------------------------------------------------ inscription (BF1)

    @Nested
    class Inscription {

        @Test
        void creeUnCompteEtudiantEtRenvoieUnJwtRs256De15Minutes() throws Exception {
            String email = uniqueEmail();
            ResultActions result = register(Map.of("email", "  " + email.toUpperCase() + " ",
                    "password", "Motdepasse2026!", "firstName", " Amina ", "lastName", "MANGA"))
                    .andExpect(status().isCreated())
                    .andExpect(header().string(HttpHeaders.LOCATION, "/api/auth/me"))
                    .andExpect(jsonPath("$.tokenType").value("Bearer"))
                    .andExpect(jsonPath("$.expiresIn").value(900))
                    .andExpect(jsonPath("$.role").value("STUDENT"))
                    .andExpect(jsonPath("$.userId").isString());

            JsonNode response = body(result);
            SignedJWT jwt = SignedJWT.parse(response.get("accessToken").asText());
            assertThat(jwt.getHeader().getAlgorithm()).isEqualTo(JWSAlgorithm.RS256);
            assertThat(jwt.getHeader().getKeyID()).isEqualTo(keys.publicKey().getKeyID());
            JWTClaimsSet claims = jwt.getJWTClaimsSet();
            assertThat(claims.getSubject()).isEqualTo(response.get("userId").asText());
            assertThat(claims.getStringClaim("email")).isEqualTo(email);
            assertThat(claims.getStringClaim("role")).isEqualTo("STUDENT");
            assertThat(claims.getStringClaim("name")).isEqualTo("Amina MANGA");
            assertThat(claims.getIssuer()).isEqualTo("dap417-auth");
            long lifetime = claims.getExpirationTime().getTime() - claims.getIssueTime().getTime();
            assertThat(lifetime).isEqualTo(15 * 60 * 1000L);
        }

        @Test
        void enregistreLeMotDePasseHacheEnBcrypt() throws Exception {
            String email = uniqueEmail();
            register(Map.of("email", email, "password", "Motdepasse2026!", "firstName", "A", "lastName", "B"))
                    .andExpect(status().isCreated());
            String hash = users.findByEmail(email).orElseThrow().getPasswordHash();
            assertThat(hash).startsWith("$2a$").doesNotContain("Motdepasse2026!");
        }

        @Test
        void ignoreUnRoleEnvoyeParLeClient() throws Exception {
            register(Map.of("email", uniqueEmail(), "password", "Motdepasse2026!", "firstName", "A",
                    "lastName", "B", "role", "ADMIN"))
                    .andExpect(status().isCreated())
                    .andExpect(jsonPath("$.role").value("STUDENT"));
        }

        @Test
        void refuseUneAdresseDejaUtiliseeQuelleQueSoitLaCasse() throws Exception {
            String email = uniqueEmail();
            register(Map.of("email", email, "password", "Motdepasse2026!", "firstName", "A", "lastName", "B"))
                    .andExpect(status().isCreated());
            assertProblem(register(Map.of("email", email.toUpperCase(), "password", "Autre2026!!",
                    "firstName", "C", "lastName", "D")), 409, "EMAIL_ALREADY_USED");
        }

        @Test
        void refuseLesChampsInvalidesAvecUneErreurParChamp() throws Exception {
            ResultActions result = register(Map.of("email", "pas-une-adresse", "password", "court",
                    "firstName", "", "lastName", " "));
            assertProblem(result, 422, "VALIDATION_ERROR");
            result.andExpect(jsonPath("$.errors[*].field",
                            containsInAnyOrder("email", "password", "firstName", "lastName")))
                    .andExpect(jsonPath("$.errors[?(@.field=='password')].message",
                            contains("Le mot de passe doit contenir entre 8 et 72 caractères.")));
        }

        @Test
        void refuseUnMotDePasseDePlusDe72Octets() throws Exception {
            // 40 caractères accentués = 80 octets en UTF-8 : au-delà de la limite de BCrypt.
            ResultActions result = register(Map.of("email", uniqueEmail(), "password", "é".repeat(40),
                    "firstName", "A", "lastName", "B"));
            assertProblem(result, 422, "VALIDATION_ERROR");
            result.andExpect(jsonPath("$.errors[0].field").value("password"));
        }

        @Test
        void refuseUnJsonIllisible() throws Exception {
            assertProblem(mvc.perform(post("/api/auth/register").contentType(MediaType.APPLICATION_JSON)
                    .content("{\"email\": ")), 400, "MALFORMED_JSON");
        }
    }

    // ------------------------------------------------------------------ connexion (BF1, §9)

    @Nested
    class Connexion {

        @Test
        void connecteUnCompteExistant() throws Exception {
            login("agent.finances@univ.test", "Demo2026!")
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.role").value("FINANCE_AGENT"))
                    .andExpect(jsonPath("$.userId").value("6d5c4b3a-2918-4f7e-8d6c-5b4a39281706"))
                    .andExpect(jsonPath("$.expiresIn").value(900));
        }

        @Test
        void refuseUnMauvaisMotDePasseAvecUnMessageGenerique() throws Exception {
            ResultActions result = login("admin@univ.test", "mauvais-mot-de-passe");
            assertProblem(result, 401, "BAD_CREDENTIALS");
            result.andExpect(jsonPath("$.detail").value("Adresse e-mail ou mot de passe incorrect."));
        }

        @Test
        void refuseUneAdresseInconnueAvecLeMemeMessage() throws Exception {
            ResultActions result = login(uniqueEmail(), "Motdepasse2026!");
            assertProblem(result, 401, "BAD_CREDENTIALS");
            result.andExpect(jsonPath("$.detail").value("Adresse e-mail ou mot de passe incorrect."));
        }

        @Test
        void exigeLesDeuxChamps() throws Exception {
            assertProblem(login("", ""), 422, "VALIDATION_ERROR");
        }
    }

    // ------------------------------------------------------------------ S01 : jeton absent, expiré, falsifié

    @Nested
    class S01JetonInvalide {

        @Test
        void meRenvoieLeCompteDuJeton() throws Exception {
            mvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(adminToken())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(ADMIN_ID))
                    .andExpect(jsonPath("$.role").value("ADMIN"))
                    .andExpect(jsonPath("$.enabled").value(true))
                    .andExpect(jsonPath("$.createdAt", endsWith("Z")))
                    .andExpect(jsonPath("$.passwordHash").doesNotExist());
        }

        @Test
        void sansJeton() throws Exception {
            ResultActions result = mvc.perform(get("/api/auth/me"));
            assertProblem(result, 401, "UNAUTHORIZED");
            result.andExpect(header().string(HttpHeaders.WWW_AUTHENTICATE, "Bearer"));
        }

        @Test
        void jetonExpire() throws Exception {
            Instant past = Instant.now().minusSeconds(3600);
            String expired = sign(keys.signingKey(), claims(ADMIN_ID, "ADMIN", past, past.plusSeconds(900)));
            assertProblem(mvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(expired))),
                    401, "UNAUTHORIZED");
        }

        @Test
        void jetonSigneParUneAutreCle() throws Exception {
            RSAKey attacker = new RSAKeyGenerator(2048).keyID(keys.publicKey().getKeyID()).generate();
            String forged = sign(attacker, claims(ADMIN_ID, "ADMIN", Instant.now(), Instant.now().plusSeconds(900)));
            assertProblem(mvc.perform(get("/api/auth/users").header(HttpHeaders.AUTHORIZATION, bearer(forged))),
                    401, "UNAUTHORIZED");
        }

        @Test
        void jetonHs256AvecLeSecretDeDeveloppement() throws Exception {
            SignedJWT hs = new SignedJWT(new JWSHeader(JWSAlgorithm.HS256),
                    claims(ADMIN_ID, "ADMIN", Instant.now(), Instant.now().plusSeconds(900)));
            hs.sign(new MACSigner("local-demo-secret-change-this-to-at-least-32-bytes"));
            assertProblem(mvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION, bearer(hs.serialize()))),
                    401, "UNAUTHORIZED");
        }

        @Test
        void roleModifieDansLeJetonSansNouvelleSignature() throws Exception {
            String[] parts = newStudentToken().split("\\.");
            JsonNode payload = json.readTree(Base64.getUrlDecoder().decode(parts[1]));
            ((com.fasterxml.jackson.databind.node.ObjectNode) payload).put("role", "ADMIN");
            String tampered = parts[0] + "." + Base64.getUrlEncoder().withoutPadding()
                    .encodeToString(json.writeValueAsBytes(payload)) + "." + parts[2];
            assertProblem(mvc.perform(get("/api/auth/users").header(HttpHeaders.AUTHORIZATION, bearer(tampered))),
                    401, "UNAUTHORIZED");
        }

        @Test
        void autreEmetteur() throws Exception {
            JWTClaimsSet other = new JWTClaimsSet.Builder(claims(ADMIN_ID, "ADMIN", Instant.now(),
                    Instant.now().plusSeconds(900))).issuer("pirate").build();
            assertProblem(mvc.perform(get("/api/auth/me").header(HttpHeaders.AUTHORIZATION,
                    bearer(sign(keys.signingKey(), other)))), 401, "UNAUTHORIZED");
        }

        static JWTClaimsSet claims(String sub, String role, Instant issued, Instant expires) {
            return new JWTClaimsSet.Builder().subject(sub).issuer("dap417-auth").claim("role", role)
                    .issueTime(Date.from(issued)).expirationTime(Date.from(expires)).build();
        }

        static String sign(RSAKey key, JWTClaimsSet claims) throws Exception {
            SignedJWT jwt = new SignedJWT(new JWSHeader.Builder(JWSAlgorithm.RS256).keyID(key.getKeyID()).build(), claims);
            jwt.sign(new RSASSASigner(key));
            return jwt.serialize();
        }
    }

    // ------------------------------------------------------------------ comptes et rôles (BF13, RG5, S02)

    @Nested
    class GestionDesComptes {

        @Test
        void s02UnEtudiantNeListePasLesComptes() throws Exception {
            assertProblem(mvc.perform(get("/api/auth/users").header(HttpHeaders.AUTHORIZATION,
                    bearer(newStudentToken()))), 403, "FORBIDDEN");
        }

        @Test
        void s02UnEtudiantNeChangePasUnRole() throws Exception {
            String student = newStudentToken();
            String studentId = SignedJWT.parse(student).getJWTClaimsSet().getSubject();
            assertProblem(mvc.perform(patch("/api/auth/users/{id}/role", studentId)
                    .header(HttpHeaders.AUTHORIZATION, bearer(student))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"ADMIN\"}")), 403, "FORBIDDEN");
            assertThat(users.findById(UUID.fromString(studentId)).orElseThrow().getRole()).isEqualTo(Role.STUDENT);
        }

        @Test
        void listeLesComptesAuFormatPageDuContrat() throws Exception {
            mvc.perform(get("/api/auth/users").param("size", "2")
                            .header(HttpHeaders.AUTHORIZATION, bearer(adminToken())))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.content", hasSize(2)))
                    .andExpect(jsonPath("$.content[0].passwordHash").doesNotExist())
                    .andExpect(jsonPath("$.page.size").value(2))
                    .andExpect(jsonPath("$.page.number").value(0))
                    .andExpect(jsonPath("$.page.totalElements", greaterThanOrEqualTo(5)))
                    .andExpect(jsonPath("$.page.totalPages").isNumber());
        }

        @Test
        void filtreParRoleEtParTexte() throws Exception {
            String admin = adminToken();
            mvc.perform(get("/api/auth/users").param("role", "FINANCE_AGENT")
                            .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.content[*].role", everyItem(is("FINANCE_AGENT"))))
                    .andExpect(jsonPath("$.content[*].email", hasItem("agent.finances@univ.test")));
            mvc.perform(get("/api/auth/users").param("q", "ATANG")
                            .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                    .andExpect(jsonPath("$.content[*].lastName", contains("ATANGANA")));
            // Un joker SQL saisi est cherché tel quel, il ne renvoie pas tous les comptes.
            mvc.perform(get("/api/auth/users").param("q", "%")
                            .header(HttpHeaders.AUTHORIZATION, bearer(admin)))
                    .andExpect(jsonPath("$.content", hasSize(0)));
        }

        @Test
        void refuseUneTailleDePageHorsLimites() throws Exception {
            assertProblem(mvc.perform(get("/api/auth/users").param("size", "500")
                    .header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))), 422, "VALIDATION_ERROR");
        }

        @Test
        void changeLeRoleEtTraceLeChangement() throws Exception {
            String studentId = SignedJWT.parse(newStudentToken()).getJWTClaimsSet().getSubject();
            mvc.perform(patch("/api/auth/users/{id}/role", studentId)
                            .header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                            .header("X-Correlation-Id", "req-test-rg5")
                            .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"INSCRIPTION_AGENT\"}"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.id").value(studentId))
                    .andExpect(jsonPath("$.role").value("INSCRIPTION_AGENT"));

            var trace = roleChanges.findByUserIdOrderByChangedAtDesc(UUID.fromString(studentId));
            assertThat(trace).hasSize(1);
            assertThat(trace.getFirst().getOldRole()).isEqualTo(Role.STUDENT);
            assertThat(trace.getFirst().getNewRole()).isEqualTo(Role.INSCRIPTION_AGENT);
            assertThat(trace.getFirst().getChangedBy()).isEqualTo(UUID.fromString(ADMIN_ID));
            assertThat(trace.getFirst().getCorrelationId()).isEqualTo("req-test-rg5");

            // Le nouveau rôle est porté par le prochain jeton.
            String email = users.findById(UUID.fromString(studentId)).orElseThrow().getEmail();
            login(email, "Motdepasse2026!").andExpect(jsonPath("$.role").value("INSCRIPTION_AGENT"));
        }

        @Test
        void unAdministrateurNeChangePasSonPropreRole() throws Exception {
            assertProblem(mvc.perform(patch("/api/auth/users/{id}/role", ADMIN_ID)
                    .header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"STUDENT\"}")),
                    422, "CANNOT_CHANGE_OWN_ROLE");
        }

        @Test
        void compteInconnu() throws Exception {
            assertProblem(mvc.perform(patch("/api/auth/users/{id}/role", UUID.randomUUID())
                    .header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"STUDENT\"}")), 404, "USER_NOT_FOUND");
        }

        @Test
        void roleInconnuOuAbsent() throws Exception {
            String admin = adminToken();
            String id = SignedJWT.parse(newStudentToken()).getJWTClaimsSet().getSubject();
            ResultActions unknown = mvc.perform(patch("/api/auth/users/{id}/role", id)
                    .header(HttpHeaders.AUTHORIZATION, bearer(admin))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"SUPER_ADMIN\"}"));
            assertProblem(unknown, 422, "VALIDATION_ERROR");
            unknown.andExpect(jsonPath("$.errors[0].field").value("role"));

            assertProblem(mvc.perform(patch("/api/auth/users/{id}/role", id)
                    .header(HttpHeaders.AUTHORIZATION, bearer(admin))
                    .contentType(MediaType.APPLICATION_JSON).content("{}")), 422, "VALIDATION_ERROR");
        }

        @Test
        void identifiantMalForme() throws Exception {
            assertProblem(mvc.perform(patch("/api/auth/users/{id}/role", "123")
                    .header(HttpHeaders.AUTHORIZATION, bearer(adminToken()))
                    .contentType(MediaType.APPLICATION_JSON).content("{\"role\":\"STUDENT\"}")), 400, "INVALID_PARAMETER");
        }
    }

    // ------------------------------------------------------------------ transverse

    @Nested
    class Transverse {

        @Test
        void publieLaClePubliqueSansSaPartiePrivee() throws Exception {
            mvc.perform(get("/.well-known/jwks.json"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.keys", hasSize(1)))
                    .andExpect(jsonPath("$.keys[0].kty").value("RSA"))
                    .andExpect(jsonPath("$.keys[0].alg").value("RS256"))
                    .andExpect(jsonPath("$.keys[0].use").value("sig"))
                    .andExpect(jsonPath("$.keys[0].kid").value(keys.publicKey().getKeyID()))
                    .andExpect(jsonPath("$.keys[0].n").isString())
                    .andExpect(jsonPath("$.keys[0].d").doesNotExist())
                    .andExpect(jsonPath("$.keys[0].p").doesNotExist());
        }

        @Test
        void repriseEtRenvoiDeLIdentifiantDeCorrelation() throws Exception {
            ResultActions result = mvc.perform(get("/api/auth/me").header("X-Correlation-Id", "req-9f82a1c4"));
            result.andExpect(header().string("X-Correlation-Id", "req-9f82a1c4"))
                    .andExpect(jsonPath("$.correlationId").value("req-9f82a1c4"));
        }

        @Test
        void identifiantDeCorrelationDangereuxRemplace() throws Exception {
            mvc.perform(get("/api/auth/me").header("X-Correlation-Id", "abc\r\nFAUX LOG"))
                    .andExpect(header().string("X-Correlation-Id", matchesPattern("[0-9a-f-]{36}")));
        }

        @Test
        void santeAccessibleSansJeton() throws Exception {
            mvc.perform(get("/actuator/health")).andExpect(status().isOk()).andExpect(jsonPath("$.status").value("UP"));
        }

        @Test
        void routeInconnue() throws Exception {
            assertProblem(mvc.perform(get("/api/auth/nexiste-pas").header(HttpHeaders.AUTHORIZATION,
                    bearer(adminToken()))), 404, "NOT_FOUND");
        }
    }

    // ------------------------------------------------------------------ mot de passe

    @Nested
    class MotDePasse {

        ResultActions post(String path, Object body, String token) throws Exception {
            var request = org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post(path)
                    .contentType(MediaType.APPLICATION_JSON).content(json.writeValueAsString(body));
            if (token != null) {
                request.header(HttpHeaders.AUTHORIZATION, bearer(token));
            }
            return mvc.perform(request);
        }

        String registerStudent(String email) throws Exception {
            return tokenOf(register(Map.of("email", email, "password", "Motdepasse2026!",
                    "firstName", "Amina", "lastName", "MANGA")).andExpect(status().isCreated()));
        }

        @Test
        void lUtilisateurConnecteChangeSonMotDePasseEnDonnantLAncien() throws Exception {
            String email = uniqueEmail();
            String token = registerStudent(email);

            ResultActions wrong = post("/api/auth/password",
                    Map.of("currentPassword", "mauvais", "newPassword", "Nouveau2026!"), token);
            assertProblem(wrong, 422, "VALIDATION_ERROR");
            wrong.andExpect(jsonPath("$.errors[0].field").value("currentPassword"));

            post("/api/auth/password", Map.of("currentPassword", "Motdepasse2026!", "newPassword", "Nouveau2026!"), token)
                    .andExpect(status().isNoContent());
            login(email, "Motdepasse2026!").andExpect(status().isUnauthorized());
            login(email, "Nouveau2026!").andExpect(status().isOk());
        }

        @Test
        void unJetonValideEstRenouvelePourResterConnecte() throws Exception {
            String token = registerStudent(uniqueEmail());
            ResultActions renewed = post("/api/auth/refresh", Map.of(), token)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.tokenType").value("Bearer"))
                    .andExpect(jsonPath("$.expiresIn").value(900));
            assertThat(tokenOf(renewed)).isNotBlank();
            assertProblem(post("/api/auth/refresh", Map.of(), null), 401, "UNAUTHORIZED");
        }

        @Test
        void changementSansJetonRefuse() throws Exception {
            assertProblem(post("/api/auth/password", Map.of("currentPassword", "a", "newPassword", "Nouveau2026!"), null),
                    401, "UNAUTHORIZED");
        }

        @Test
        void lienParEmailUtilisableUneSeuleFois() throws Exception {
            String email = uniqueEmail();
            registerStudent(email);
            org.mockito.Mockito.clearInvocations(mail);

            post("/api/auth/password/forgot", Map.of("email", email.toUpperCase()), null).andExpect(status().isAccepted());
            var captor = org.mockito.ArgumentCaptor.forClass(org.springframework.mail.SimpleMailMessage.class);
            org.mockito.Mockito.verify(mail).send(captor.capture());
            var message = captor.getValue();
            assertThat(message.getTo()).containsExactly(email);
            var matcher = java.util.regex.Pattern.compile("token=([A-Za-z0-9_-]+)").matcher(message.getText());
            assertThat(matcher.find()).isTrue();
            String resetToken = matcher.group(1);

            post("/api/auth/password/reset", Map.of("token", resetToken, "newPassword", "Oublie2026!"), null)
                    .andExpect(status().isNoContent());
            login(email, "Oublie2026!").andExpect(status().isOk());
            assertProblem(post("/api/auth/password/reset", Map.of("token", resetToken, "newPassword", "Autre2026!"), null),
                    422, "INVALID_RESET_TOKEN");
        }

        @Test
        void adresseInconnueMemeReponseEtAucunEmail() throws Exception {
            org.mockito.Mockito.clearInvocations(mail);
            post("/api/auth/password/forgot", Map.of("email", uniqueEmail()), null).andExpect(status().isAccepted());
            org.mockito.Mockito.verifyNoInteractions(mail);
        }

        @Test
        void jetonInventeRefuse() throws Exception {
            assertProblem(post("/api/auth/password/reset", Map.of("token", "invente", "newPassword", "Oublie2026!"), null),
                    422, "INVALID_RESET_TOKEN");
        }
    }
}
