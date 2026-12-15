package cm.univ.dap417.notification.controller;

import cm.univ.dap417.notification.common.ApiException;
import cm.univ.dap417.notification.common.CorrelationIdFilter;
import cm.univ.dap417.notification.common.GlobalExceptionHandler;
import cm.univ.dap417.notification.common.SecurityProblemHandlers;
import cm.univ.dap417.notification.config.JwtSecurityConfiguration;
import cm.univ.dap417.notification.config.PageSerializationConfiguration;
import cm.univ.dap417.notification.dto.NotificationResponse;
import cm.univ.dap417.notification.dto.UnreadCountResponse;
import cm.univ.dap417.notification.service.NotificationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.request.RequestPostProcessor;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@WebMvcTest(controllers = {NotificationController.class, InternalNotificationController.class},
        properties = "security.internal-token=test-internal-token-32-characters!")
@Import({JwtSecurityConfiguration.class, SecurityProblemHandlers.class, GlobalExceptionHandler.class,
        CorrelationIdFilter.class, PageSerializationConfiguration.class})
class NotificationControllerContractTest {
    private static final String TOKEN = "test-internal-token-32-characters!";
    private static final String USER_ID = "00000000-0000-4000-8000-000000000001";
    private static final String BODY = """
            {"recipientUserId":"00000000-0000-4000-8000-000000000001","recipientEmail":"amina@univ.test",
             "sourceService":"enrollment-service","eventType":"ENROLLMENT_VALIDATED","title":"Inscription validée",
             "message":"Votre inscription est validée.","channel":"IN_APP"}
            """;

    @Autowired MockMvc mvc;
    @MockitoBean NotificationService service;
    @MockitoBean cm.univ.dap417.notification.service.EmailPreferenceService preferences;
    @MockitoBean JwtDecoder jwtDecoder;

    private RequestPostProcessor bearer(String role) {
        Jwt jwt = Jwt.withTokenValue("token").header("alg", "RS256").subject(USER_ID)
                .claim("role", role).claim("email", "amina@univ.test").build();
        when(jwtDecoder.decode("token")).thenReturn(jwt);
        return request -> { request.addHeader("Authorization", "Bearer token"); return request; };
    }

    @Test
    void internalRouteNeedsTheServiceTokenAndAnswers202() throws Exception {
        mvc.perform(post("/api/notifications/internal").contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"));
        mvc.perform(post("/api/notifications/internal").header("X-Internal-Service-Token", "mauvais")
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isForbidden());
        verifyNoInteractions(service);

        when(service.accept(any())).thenReturn(UUID.randomUUID());
        mvc.perform(post("/api/notifications/internal").header("X-Internal-Service-Token", TOKEN)
                        .header("X-Correlation-Id", "corr-42")
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isAccepted())
                .andExpect(header().string("X-Correlation-Id", "corr-42"));
        verify(service).accept(argThat(r -> r.eventType().equals("ENROLLMENT_VALIDATED")));
    }

    @Test
    void invalidNotificationRequestIs422WithFieldErrors() throws Exception {
        mvc.perform(post("/api/notifications/internal").header("X-Internal-Service-Token", TOKEN)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(BODY.replace("IN_APP", "SMS").replace("Inscription validée", "")))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.title").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors[*].field", org.hamcrest.Matchers.hasItems("channel", "title")));

        when(service.accept(any())).thenThrow(ApiException.unprocessable("VALIDATION_ERROR", "Type d'événement inconnu."));
        mvc.perform(post("/api/notifications/internal").header("X-Internal-Service-Token", TOKEN)
                        .contentType(MediaType.APPLICATION_JSON).content(BODY))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void myNotificationsRequireATokenAndArePaged() throws Exception {
        mvc.perform(get("/api/notifications/my"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.title").value("UNAUTHORIZED"));

        var item = new NotificationResponse(UUID.randomUUID(), "ENROLLMENT_VALIDATED", "Inscription validée",
                "Votre inscription est validée.", false, Instant.parse("2026-12-12T10:00:00Z"), null);
        when(service.mine(eq(true), eq(0), eq(5), any())).thenReturn(new PageImpl<>(List.of(item), PageRequest.of(0, 5), 1));
        mvc.perform(get("/api/notifications/my").param("unreadOnly", "true").param("size", "5").with(bearer("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].eventType").value("ENROLLMENT_VALIDATED"))
                .andExpect(jsonPath("$.content[0].read").value(false))
                .andExpect(jsonPath("$.page.totalElements").value(1));

        when(service.markAllRead(any())).thenReturn(new UnreadCountResponse(2));
        mvc.perform(patch("/api/notifications/my/read-all").with(bearer("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(2));

        when(service.unreadCount(any())).thenReturn(new UnreadCountResponse(3));
        mvc.perform(get("/api/notifications/my/unread-count").with(bearer("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.count").value(3));
    }

    @Test
    void emailPreferencesAreReadAndSavedAndRequireAToken() throws Exception {
        var response = new cm.univ.dap417.notification.dto.EmailPreferencesResponse(java.util.List.of(
                new cm.univ.dap417.notification.dto.EmailPreferencesResponse.Item("ENROLLMENT_REJECTED", true, true),
                new cm.univ.dap417.notification.dto.EmailPreferencesResponse.Item("DOCUMENT_REVIEWED", true, false)),
                java.time.Instant.parse("2026-12-15T08:00:00Z"));
        mvc.perform(get("/api/notifications/my/preferences")).andExpect(status().isUnauthorized());

        when(preferences.mine(any())).thenReturn(response);
        mvc.perform(get("/api/notifications/my/preferences").with(bearer("STUDENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items[0].mandatory").value(true))
                .andExpect(jsonPath("$.items[1].eventType").value("DOCUMENT_REVIEWED"));

        when(preferences.update(any(), any())).thenReturn(response);
        mvc.perform(put("/api/notifications/my/preferences").with(bearer("STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON).content("{\"emailEvents\":[\"DOCUMENT_REVIEWED\"]}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.updatedAt").value("2026-12-15T08:00:00Z"));
        mvc.perform(put("/api/notifications/my/preferences").with(bearer("STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON).content("{}"))
                .andExpect(status().isUnprocessableEntity());
    }

    @Test
    void markReadIsReservedToTheRecipient() throws Exception {
        UUID id = UUID.randomUUID();
        when(service.markRead(eq(id), any())).thenThrow(ApiException.forbidden("Cette notification ne vous est pas adressée."));
        mvc.perform(patch("/api/notifications/{id}/read", id).with(bearer("STUDENT")))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.title").value("FORBIDDEN"));
        mvc.perform(patch("/api/notifications/{id}/read", "pas-un-uuid").with(bearer("STUDENT")))
                .andExpect(status().isUnprocessableEntity());
    }
}
