package cm.univ.dap417.enrollment.controller;

import cm.univ.dap417.enrollment.common.ApiException;
import cm.univ.dap417.enrollment.common.CorrelationIdFilter;
import cm.univ.dap417.enrollment.common.GlobalExceptionHandler;
import cm.univ.dap417.enrollment.common.SecurityProblemHandlers;
import cm.univ.dap417.enrollment.config.JwtSecurityConfiguration;
import cm.univ.dap417.enrollment.dto.EnrollmentStatsResponse;
import cm.univ.dap417.enrollment.dto.EnrollmentSubmitRequest;
import cm.univ.dap417.enrollment.service.EnrollmentService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest({EnrollmentController.class, InternalEnrollmentController.class})
@Import({JwtSecurityConfiguration.class, SecurityProblemHandlers.class,
        GlobalExceptionHandler.class, CorrelationIdFilter.class})
class EnrollmentControllerContractTest {
    @Autowired MockMvc mvc;
    @MockitoBean EnrollmentService service;
    @MockitoBean JwtDecoder jwtDecoder;

    private static final String STUDENT_ID = "00000000-0000-4000-8000-000000000001";
    private static final String ENROLLMENT_ID = "00000000-0000-4000-8000-000000000010";

    /** Jeton « sub~role » : le décodeur simulé le transforme en JWT, converti par la vraie configuration. */
    private static RequestPostProcessor bearer(String userId, String role) {
        return request -> {
            request.addHeader("Authorization", "Bearer " + userId + "~" + role);
            return request;
        };
    }

    @BeforeEach
    void decodeTestTokens() {
        when(jwtDecoder.decode(anyString())).thenAnswer(call -> {
            String[] parts = call.<String>getArgument(0).split("~");
            return Jwt.withTokenValue(call.getArgument(0)).header("alg", "RS256")
                    .subject(parts[0]).claim("role", parts[1]).claim("email", "test@univ.test").build();
        });
    }

    @Test
    void formationsArePublicAndDoNotRequireAuthentication() throws Exception {
        when(service.formations(null)).thenReturn(java.util.List.of());
        mvc.perform(get("/api/formations"))
                .andExpect(status().isOk())
                .andExpect(content().contentTypeCompatibleWith(MediaType.APPLICATION_JSON))
                .andExpect(jsonPath("$").isArray());
    }

    @Test
    void missingAuthenticationReturns401ProblemDetail() throws Exception {
        mvc.perform(get("/api/enrollments/my"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("UNAUTHORIZED"));
    }

    @Test
    void invalidEnrollmentRequestReturns422() throws Exception {
        mvc.perform(post("/api/enrollments")
                        .with(bearer(STUDENT_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors").isArray())
                .andExpect(jsonPath("$.erreurs").doesNotExist());
    }

    @Test
    void duplicateActiveEnrollmentReturns409() throws Exception {
        when(service.submit(any(EnrollmentSubmitRequest.class), any()))
                .thenThrow(ApiException.conflict("ACTIVE_ENROLLMENT_EXISTS", "Une demande active existe déjà."));

        mvc.perform(post("/api/enrollments")
                        .with(bearer(STUDENT_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"formationId\":\"11111111-1111-4111-8111-111111111111\",\"academicYear\":\"2026-2027\",\"type\":\"INSCRIPTION\"}"))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("ACTIVE_ENROLLMENT_EXISTS"));
    }

    @Test
    void rejectionWithoutReasonReturns422() throws Exception {
        when(service.decide(any(UUID.class), any(), any()))
                .thenThrow(ApiException.unprocessable("REJECTION_REASON_REQUIRED", "Un motif obligatoire est requis."));

        mvc.perform(patch("/api/enrollments/{id}/decide", ENROLLMENT_ID)
                        .with(bearer(STUDENT_ID, "INSCRIPTION_AGENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"decision\":\"REJETER\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("REASON_REQUIRED"));
    }

    @Test
    void agentQueueRejectsAnUnknownSortAndExposesStatusCounts() throws Exception {
        mvc.perform(get("/api/enrollments").param("sort", "random")
                        .with(bearer(STUDENT_ID, "INSCRIPTION_AGENT")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));

        when(service.stats(any())).thenReturn(new EnrollmentStatsResponse(
                java.util.Map.of(cm.univ.dap417.enrollment.domain.EnrollmentStatus.SOUMIS, 4L)));
        mvc.perform(get("/api/enrollments/stats").with(bearer(STUDENT_ID, "INSCRIPTION_AGENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.counts.SOUMIS").value(4));
    }

    @Test
    void agentMessageReturns201AndAnEmptyMessageIs422() throws Exception {
        when(service.sendMessage(any(UUID.class), any(), any())).thenReturn(new cm.univ.dap417.enrollment.dto.EnrollmentHistoryResponse(
                UUID.randomUUID(), UUID.fromString(ENROLLMENT_ID), "SOUMIS", "SOUMIS", UUID.fromString(STUDENT_ID),
                "Passez au bureau B12.", "corr-1", java.time.Instant.parse("2026-12-12T10:00:00Z"), "MESSAGE"));
        mvc.perform(post("/api/enrollments/{id}/messages", ENROLLMENT_ID)
                        .with(bearer(STUDENT_ID, "INSCRIPTION_AGENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Passez au bureau B12.\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.kind").value("MESSAGE"))
                .andExpect(jsonPath("$.comment").value("Passez au bureau B12."));

        mvc.perform(post("/api/enrollments/{id}/messages", ENROLLMENT_ID)
                        .with(bearer(STUDENT_ID, "INSCRIPTION_AGENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"  \"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
    }

    @Test
    void studentReplyReturns201AndIsRefusedWithoutAgentMessage() throws Exception {
        when(service.reply(any(UUID.class), any(), any())).thenReturn(new cm.univ.dap417.enrollment.dto.EnrollmentHistoryResponse(
                UUID.randomUUID(), UUID.fromString(ENROLLMENT_ID), "SOUMIS", "SOUMIS", UUID.fromString(STUDENT_ID),
                "Je passe demain.", "corr-1", java.time.Instant.parse("2026-12-12T10:00:00Z"), "REPLY"));
        mvc.perform(post("/api/enrollments/{id}/replies", ENROLLMENT_ID)
                        .with(bearer(STUDENT_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Je passe demain.\"}"))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.kind").value("REPLY"));

        when(service.reply(any(UUID.class), any(), any())).thenThrow(ApiException.conflict("NO_MESSAGE_TO_REPLY",
                "Vous pourrez répondre dès que le service des inscriptions vous aura écrit."));
        mvc.perform(post("/api/enrollments/{id}/replies", ENROLLMENT_ID)
                        .with(bearer(STUDENT_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"message\":\"Bonjour\"}"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.title").value("NO_MESSAGE_TO_REPLY"));
    }

    @Test
    void studentCannotAccessAnotherEnrollmentsHistory() throws Exception {
        when(service.getById(any(UUID.class), any()))
                .thenThrow(ApiException.forbidden("Cette inscription ne vous appartient pas."));

        mvc.perform(get("/api/enrollments/{id}", ENROLLMENT_ID)
                        .with(bearer(STUDENT_ID, "STUDENT")))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("FORBIDDEN"));
    }

    @Test
    void malformedJsonRemains400() throws Exception {
        mvc.perform(post("/api/enrollments")
                        .with(bearer(STUDENT_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{ this is not json"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("INVALID_REQUEST"));
    }

    @Test
    void unsupportedMethodReturns405InsteadOf500() throws Exception {
        mvc.perform(delete("/api/enrollments/my")
                        .with(bearer(STUDENT_ID, "STUDENT")))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("METHOD_NOT_ALLOWED"));
    }

    @Test
    void internalDocumentReviewRequiresTheInternalTokenEvenWithoutJwt() throws Exception {
        String body = "{\"studentUserId\":\"" + STUDENT_ID + "\",\"docType\":\"CNI\",\"status\":\"NON_CONFORME\",\"reason\":\"Floue\"}";
        mvc.perform(post("/api/enrollments/internal/document-reviewed")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("FORBIDDEN"));
        mvc.perform(post("/api/enrollments/internal/document-reviewed")
                        .header("X-Internal-Service-Token", "dev-internal-token-change-me-32chars")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNoContent());
        org.mockito.Mockito.verify(service).documentReviewed(any());
    }

    @Test
    void internalPaymentRoutesRequireTheInternalToken() throws Exception {
        mvc.perform(get("/api/enrollments/internal/" + ENROLLMENT_ID + "/payment-context"))
                .andExpect(status().isForbidden());
        when(service.paymentContext(any())).thenReturn(new cm.univ.dap417.enrollment.dto.PaymentContext(
                java.util.UUID.fromString(ENROLLMENT_ID), java.util.UUID.fromString(STUDENT_ID), "SOUMIS", 250000,
                "Informatique — Licence 3", "2026-2027"));
        mvc.perform(get("/api/enrollments/internal/" + ENROLLMENT_ID + "/payment-context")
                        .header("X-Internal-Service-Token", "dev-internal-token-change-me-32chars"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.tuitionFee").value(250000))
                .andExpect(jsonPath("$.studentUserId").value(STUDENT_ID));
        String body = "{\"enrollmentId\":\"" + ENROLLMENT_ID + "\",\"paymentRef\":\"PAY-2026-00042\"}";
        mvc.perform(post("/api/enrollments/internal/payment-confirmed")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mvc.perform(post("/api/enrollments/internal/payment-confirmed")
                        .header("X-Internal-Service-Token", "dev-internal-token-change-me-32chars")
                        .contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isNoContent());
        org.mockito.Mockito.verify(service).paymentConfirmed(any());
    }
}
