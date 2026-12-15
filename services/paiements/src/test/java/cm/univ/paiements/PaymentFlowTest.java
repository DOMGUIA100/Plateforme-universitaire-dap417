package cm.univ.paiements;

import cm.univ.paiements.common.ApiException;
import cm.univ.paiements.domain.PaymentCallback;
import cm.univ.paiements.dto.EnrollmentPaymentContext;
import cm.univ.paiements.repository.FinancialAlertRepository;
import cm.univ.paiements.repository.PaymentCallbackRepository;
import cm.univ.paiements.repository.PaymentRepository;
import cm.univ.paiements.service.CallbackSignature;
import cm.univ.paiements.service.EnrollmentClient;
import cm.univ.paiements.service.PaymentConfirmed;
import cm.univ.paiements.service.NotificationClient;
import cm.univ.paiements.service.PaymentNotification;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.ResultActions;
import org.springframework.test.web.servlet.request.MockHttpServletRequestBuilder;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.time.Instant;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

/**
 * Paiements de bout en bout dans le service : routes HTTP, sécurité, PostgreSQL réel (Flyway V1 à V5).
 * L'opérateur simulé n'envoie pas de rappel ici ; les rappels sont signés par le test comme le ferait l'opérateur.
 */
@SpringBootTest(properties = "payment.operator.enabled=false")
@AutoConfigureMockMvc
@Testcontainers(disabledWithoutDocker = true)
class PaymentFlowTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16")
            .withDatabaseName("university_test").withUsername("test").withPassword("test");

    @DynamicPropertySource
    static void properties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl() + (POSTGRES.getJdbcUrl().contains("?") ? "&" : "?") + "currentSchema=schema_payments");
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.create-schemas", () -> "true");
    }

    static final String TOKEN = "dev-internal-token-change-me-32chars";
    final UUID student = UUID.fromString("5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f");
    final UUID otherStudent = UUID.randomUUID();
    final UUID financeAgent = UUID.fromString("6d5c4b3a-2918-4f7e-8d6c-5b4a39281706");

    @Autowired MockMvc mvc;
    @Autowired ObjectMapper mapper;
    @Autowired PaymentRepository payments;
    @Autowired PaymentCallbackRepository callbacks;
    @Autowired FinancialAlertRepository alerts;
    @Autowired CallbackSignature signature;
    @MockitoBean JwtDecoder jwtDecoder;
    @MockitoBean NotificationClient notifications;
    @MockitoBean EnrollmentClient enrollments;

    @BeforeEach
    void clean() {
        alerts.deleteAll();
        callbacks.deleteAll();
        payments.deleteAll();
        // Par défaut : demande de l'étudiant, soumise, frais de 250 000 FCFA.
        when(enrollments.paymentContext(any())).thenAnswer(call -> context(call.getArgument(0), student, "SOUMIS"));
    }

    private static EnrollmentPaymentContext context(UUID enrollment, UUID owner, String status) {
        return new EnrollmentPaymentContext(enrollment, owner, status, 250000, "Informatique — Licence 3", "2026-2027");
    }

    private MockHttpServletRequestBuilder as(MockHttpServletRequestBuilder request, UUID user, String role) {
        String token = "jwt-" + user + "-" + role;
        Jwt jwt = Jwt.withTokenValue(token).header("alg", "RS256").subject(user.toString())
                .claim("role", role).claim("email", role.toLowerCase() + "@univ.test").build();
        when(jwtDecoder.decode(token)).thenReturn(jwt);
        return request.header("Authorization", "Bearer " + token);
    }

    private ResultActions pay(UUID enrollment, long amount, String channel, String key) throws Exception {
        return mvc.perform(as(post("/api/payments"), student, "STUDENT").header("Idempotency-Key", key)
                .contentType(MediaType.APPLICATION_JSON)
                .content("{\"enrollmentId\":\"" + enrollment + "\",\"amount\":" + amount + ",\"channel\":\"" + channel + "\"}"));
    }

    private JsonNode json(ResultActions result) throws Exception {
        return mapper.readTree(result.andReturn().getResponse().getContentAsString());
    }

    private ResultActions callback(String eventId, String ref, String status, long timestamp) throws Exception {
        String body = "{\"eventId\":\"" + eventId + "\",\"paymentRef\":\"" + ref + "\",\"status\":\"" + status + "\"}";
        return mvc.perform(post("/api/payments/callback").contentType(MediaType.APPLICATION_JSON).content(body)
                .header("X-Timestamp", Long.toString(timestamp))
                .header("X-Signature", signature.sign(timestamp, body)));
    }

    private long now() { return Instant.now().getEpochSecond(); }

    @Test
    void scenario3SameIdempotencyKeyReturnsTheSamePaymentAndASecondAttemptWaits() throws Exception {
        UUID enrollment = UUID.randomUUID();
        JsonNode created = json(pay(enrollment, 50000, "MOBILE_MONEY", "key-0001-abcdef").andExpect(status().isCreated()));
        assertThat(created.get("status").asText()).isEqualTo("EN_ATTENTE");
        assertThat(created.get("paymentRef").asText()).matches("PAY-\\d{4}-\\d{5}");
        assertThat(created.get("studentUserId").asText()).isEqualTo(student.toString());
        assertThat(created.get("amount").asLong()).isEqualTo(50000);

        JsonNode replay = json(pay(enrollment, 50000, "MOBILE_MONEY", "key-0001-abcdef").andExpect(status().isOk()));
        assertThat(replay.get("id").asText()).isEqualTo(created.get("id").asText());
        assertThat(payments.count()).isEqualTo(1);

        pay(enrollment, 50000, "MOBILE_MONEY", "key-0002-abcdef").andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("PAYMENT_IN_PROGRESS"));
    }

    @Test
    void theEnrollmentIsCheckedWithInscriptionsBeforeAnyPayment() throws Exception {
        UUID enrollment = UUID.randomUUID();
        pay(enrollment, 249999, "MOBILE_MONEY", "key-amount-0001").andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("AMOUNT_MISMATCH"))
                .andExpect(jsonPath("$.detail").value(org.hamcrest.Matchers.containsString("250 000 FCFA")));

        when(enrollments.paymentContext(enrollment)).thenReturn(context(enrollment, otherStudent, "SOUMIS"));
        pay(enrollment, 250000, "MOBILE_MONEY", "key-owner-00001").andExpect(status().isForbidden());

        when(enrollments.paymentContext(enrollment)).thenReturn(context(enrollment, student, "REJETE"));
        pay(enrollment, 250000, "MOBILE_MONEY", "key-closed-0001").andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("ENROLLMENT_CLOSED"));

        when(enrollments.paymentContext(enrollment)).thenThrow(new ApiException(HttpStatus.NOT_FOUND,
                "ENROLLMENT_NOT_FOUND", "Cette demande d'inscription est introuvable."));
        pay(enrollment, 250000, "MOBILE_MONEY", "key-unknown-001").andExpect(status().isNotFound())
                .andExpect(jsonPath("$.title").value("ENROLLMENT_NOT_FOUND"));

        UUID unreachable = UUID.randomUUID();
        when(enrollments.paymentContext(unreachable)).thenThrow(ApiException.unavailable("Inscriptions injoignable."));
        pay(unreachable, 250000, "MOBILE_MONEY", "key-unavail-001").andExpect(status().isServiceUnavailable())
                .andExpect(jsonPath("$.title").value("DEPENDENCY_UNAVAILABLE"));
        assertThat(payments.count()).isZero();

        // Le montant exact des frais est accepté.
        pay(UUID.randomUUID(), 250000, "MOBILE_MONEY", "key-exact-00001").andExpect(status().isCreated());
    }

    @Test
    void operatorOutageReturns503AndRecordsNothing() throws Exception {
        pay(UUID.randomUUID(), 50003, "CARD", "key-down-0001").andExpect(status().isServiceUnavailable())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("PAYMENT_PROVIDER_UNAVAILABLE"));
        assertThat(payments.count()).isZero();
    }

    @Test
    void invalidRequestsAreRefused() throws Exception {
        mvc.perform(post("/api/payments").contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnauthorized());
        pay(UUID.randomUUID(), 50000, "MOBILE_MONEY", "short").andExpect(status().isUnprocessableEntity());
        pay(UUID.randomUUID(), 0, "MOBILE_MONEY", "key-zero-00001").andExpect(status().isUnprocessableEntity());
        mvc.perform(as(post("/api/payments"), student, "STUDENT").header("Idempotency-Key", "key-float-0001")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enrollmentId\":\"" + UUID.randomUUID() + "\",\"amount\":50000.5,\"channel\":\"CARD\"}"))
                .andExpect(status().isBadRequest());
        mvc.perform(as(post("/api/payments"), financeAgent, "FINANCE_AGENT").header("Idempotency-Key", "key-agent-0001")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"enrollmentId\":\"" + UUID.randomUUID() + "\",\"amount\":50000,\"channel\":\"CARD\"}"))
                .andExpect(status().isForbidden());
    }

    @Test
    void scenario2SignedCallbackConfirmsOnceAndDuplicatesOrLateCallbacksChangeNothing() throws Exception {
        UUID enrollment = UUID.randomUUID();
        String ref = json(pay(enrollment, 50004, "MOBILE_MONEY", "key-dup-000001")).get("paymentRef").asText();

        callback("evt-1", ref, "SUCCES", now()).andExpect(status().isNoContent());
        callback("evt-1", ref, "SUCCES", now()).andExpect(status().isNoContent());
        callback("evt-2", ref, "ECHEC", now()).andExpect(status().isNoContent());

        assertThat(payments.findAll()).singleElement().satisfies(p -> assertThat(p.getStatus().name()).isEqualTo("CONFIRME"));
        assertThat(callbacks.findByPaymentRefOrderByReceivedAtAsc(ref)).extracting(PaymentCallback::getOutcome)
                .containsExactly(PaymentCallback.Outcome.APPLIQUE, PaymentCallback.Outcome.DOUBLON,
                        PaymentCallback.Outcome.DEJA_FINAL);
        ArgumentCaptor<PaymentNotification> sent = ArgumentCaptor.forClass(PaymentNotification.class);
        verify(notifications, times(1)).afterCommit(sent.capture());
        ArgumentCaptor<PaymentConfirmed> confirmed = ArgumentCaptor.forClass(PaymentConfirmed.class);
        verify(enrollments, times(1)).confirmed(confirmed.capture());
        assertThat(confirmed.getValue().enrollmentId()).isEqualTo(enrollment);
        assertThat(confirmed.getValue().paymentRef()).isEqualTo(ref);
        assertThat(sent.getValue().eventType()).isEqualTo("PAYMENT_CONFIRMED");
        assertThat(sent.getValue().email()).isEqualTo("student@univ.test");
        assertThat(sent.getValue().message()).contains("50 004 FCFA").contains(ref);

        // Inscriptions lit le paiement confirmé (RG1), puis plus aucun nouveau paiement n'est possible.
        mvc.perform(get("/api/payments/internal/by-enrollment/{id}", enrollment).header("X-Internal-Service-Token", TOKEN))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CONFIRME"))
                .andExpect(jsonPath("$.paymentRef").value(ref));
        pay(enrollment, 50000, "CARD", "key-dup-000002").andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("ALREADY_PAID"));
    }

    @Test
    void forgedOrStaleCallbacksAreRefused() throws Exception {
        String ref = json(pay(UUID.randomUUID(), 50000, "CARD", "key-forged-0001")).get("paymentRef").asText();
        String body = "{\"eventId\":\"evt-x\",\"paymentRef\":\"" + ref + "\",\"status\":\"SUCCES\"}";
        mvc.perform(post("/api/payments/callback").contentType(MediaType.APPLICATION_JSON).content(body)
                        .header("X-Timestamp", Long.toString(now())).header("X-Signature", "00".repeat(32)))
                .andExpect(status().isUnauthorized()).andExpect(jsonPath("$.title").value("INVALID_SIGNATURE"));
        callback("evt-old", ref, "SUCCES", now() - 600).andExpect(status().isUnauthorized());
        callback("evt-y", "PAY-2026-99999", "SUCCES", now()).andExpect(status().isNotFound());
        assertThat(payments.findAll()).singleElement().satisfies(p -> assertThat(p.getStatus().name()).isEqualTo("EN_ATTENTE"));
        verify(notifications, never()).afterCommit(any());
    }

    @Test
    void refusedPaymentIsNotifiedAndCanBeRetried() throws Exception {
        UUID enrollment = UUID.randomUUID();
        String ref = json(pay(enrollment, 50001, "MOBILE_MONEY", "key-refused-001")).get("paymentRef").asText();
        callback("evt-r", ref, "ECHEC", now()).andExpect(status().isNoContent());
        ArgumentCaptor<PaymentNotification> sent = ArgumentCaptor.forClass(PaymentNotification.class);
        verify(notifications).afterCommit(sent.capture());
        assertThat(sent.getValue().eventType()).isEqualTo("PAYMENT_FAILED");

        pay(enrollment, 50000, "MOBILE_MONEY", "key-refused-002").andExpect(status().isCreated());
        mvc.perform(get("/api/payments/internal/by-enrollment/{id}", enrollment).header("X-Internal-Service-Token", TOKEN))
                .andExpect(jsonPath("$.status").value("EN_ATTENTE"));
        mvc.perform(as(get("/api/payments/my"), student, "STUDENT"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.page.totalElements").value(2))
                .andExpect(jsonPath("$.content[0].status").value("EN_ATTENTE"))
                .andExpect(jsonPath("$.content[1].status").value("ECHOUE"));
    }

    @Test
    void cashPaymentIsConfirmedOfflineByTheFinanceAgentOnly() throws Exception {
        String id = json(pay(UUID.randomUUID(), 250000, "CASH", "key-cash-000001")).get("id").asText();
        String body = "{\"comment\":\"Reçu de caisse n° 2026-118\"}";

        mvc.perform(as(patch("/api/payments/{id}/offline-confirmation", id), student, "STUDENT")
                .contentType(MediaType.APPLICATION_JSON).content(body)).andExpect(status().isForbidden());
        mvc.perform(as(patch("/api/payments/{id}/offline-confirmation", id), financeAgent, "FINANCE_AGENT")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isOk()).andExpect(jsonPath("$.status").value("CONFIRME"))
                .andExpect(jsonPath("$.confirmedBy").value(financeAgent.toString()));
        mvc.perform(as(patch("/api/payments/{id}/offline-confirmation", id), financeAgent, "FINANCE_AGENT"))
                .andExpect(status().isConflict()).andExpect(jsonPath("$.title").value("ALREADY_PAID"));
        assertThat(payments.findAll()).singleElement()
                .satisfies(p -> assertThat(p.getConfirmationComment()).isEqualTo("Reçu de caisse n° 2026-118"));
        verify(notifications).afterCommit(any());

        mvc.perform(as(get("/api/payments"), financeAgent, "FINANCE_AGENT").param("status", "CONFIRME"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.content[0].id").value(id));
        mvc.perform(as(get("/api/payments"), student, "STUDENT")).andExpect(status().isForbidden());
    }

    @Test
    void paymentDetailIsVisibleToItsOwnerAndTheFinanceAgentOnly() throws Exception {
        String id = json(pay(UUID.randomUUID(), 50000, "CARD", "key-detail-0001")).get("id").asText();
        mvc.perform(as(get("/api/payments/{id}", id), student, "STUDENT")).andExpect(status().isOk());
        mvc.perform(as(get("/api/payments/{id}", id), financeAgent, "FINANCE_AGENT")).andExpect(status().isOk());
        mvc.perform(as(get("/api/payments/{id}", id), otherStudent, "STUDENT")).andExpect(status().isForbidden());
        mvc.perform(as(get("/api/payments/{id}", UUID.randomUUID()), student, "STUDENT")).andExpect(status().isNotFound());
    }

    @Test
    void scenario4RejectedAfterPaymentRaisesOneFinancialAlert() throws Exception {
        UUID enrollment = UUID.randomUUID();
        String ref = json(pay(enrollment, 50000, "CARD", "key-alert-00001")).get("paymentRef").asText();
        String flag = "{\"enrollmentId\":\"" + enrollment + "\"}";

        mvc.perform(post("/api/payments/internal/flag-rejected-enrollment").contentType(MediaType.APPLICATION_JSON)
                .content(flag)).andExpect(status().isForbidden());
        // Paiement pas encore confirmé : sans objet.
        mvc.perform(post("/api/payments/internal/flag-rejected-enrollment").header("X-Internal-Service-Token", TOKEN)
                .contentType(MediaType.APPLICATION_JSON).content(flag)).andExpect(status().isNoContent());
        assertThat(alerts.count()).isZero();

        callback("evt-a", ref, "SUCCES", now());
        for (int i = 0; i < 2; i++) {
            mvc.perform(post("/api/payments/internal/flag-rejected-enrollment").header("X-Internal-Service-Token", TOKEN)
                    .contentType(MediaType.APPLICATION_JSON).content(flag)).andExpect(status().isNoContent());
        }
        mvc.perform(as(get("/api/payments/alerts"), financeAgent, "FINANCE_AGENT"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.page.totalElements").value(1))
                .andExpect(jsonPath("$.content[0].type").value("REJECTED_AFTER_PAYMENT"))
                .andExpect(jsonPath("$.content[0].paymentRef").value(ref))
                .andExpect(jsonPath("$.content[0].amount").value(50000));
        mvc.perform(get("/api/payments/internal/by-enrollment/{id}", UUID.randomUUID()).header("X-Internal-Service-Token", TOKEN))
                .andExpect(status().isNotFound());
    }
}
