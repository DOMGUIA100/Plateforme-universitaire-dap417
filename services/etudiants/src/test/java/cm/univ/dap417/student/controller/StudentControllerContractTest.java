package cm.univ.dap417.student.controller;

import cm.univ.dap417.student.common.ApiException;
import cm.univ.dap417.student.common.CorrelationIdFilter;
import cm.univ.dap417.student.common.GlobalExceptionHandler;
import cm.univ.dap417.student.common.SecurityProblemHandlers;
import cm.univ.dap417.student.config.JwtSecurityConfiguration;
import cm.univ.dap417.student.dto.ProfileRequest;
import cm.univ.dap417.student.service.StudentService;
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
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(StudentController.class)
@Import({JwtSecurityConfiguration.class, SecurityProblemHandlers.class,
        GlobalExceptionHandler.class, CorrelationIdFilter.class})
class StudentControllerContractTest {
    @Autowired MockMvc mvc;
    @MockitoBean StudentService service;
    @MockitoBean JwtDecoder jwtDecoder;

    private static final String USER_ID = "00000000-0000-4000-8000-000000000001";
    private static final String OTHER_USER_ID = "00000000-0000-4000-8000-000000000002";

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
    void searchRouteIsNotMistakenForAUserId() throws Exception {
        when(service.search(eq("manga"), any())).thenReturn(java.util.List.of(new cm.univ.dap417.student.dto.StudentSummary(
                UUID.fromString(USER_ID.toString()), "ETU-2026-AB12C345", "Amina MANGA", "amina@univ.test")));
        mvc.perform(get("/api/students/search").param("q", "manga").with(bearer(USER_ID, "ACADEMIC_AGENT")))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].matricule").value("ETU-2026-AB12C345"))
                .andExpect(jsonPath("$[0].fullName").value("Amina MANGA"));
    }

    @Test
    void missingAuthenticationReturns401ProblemDetail() throws Exception {
        mvc.perform(get("/api/students/me"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.correlationId").exists());
    }

    @Test
    void invalidProfileFieldsReturn422WithFrenchFieldMessage() throws Exception {
        mvc.perform(post("/api/students/profile")
                        .with(bearer(USER_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"\",\"lastName\":\"MANGA\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.errors[0].field").value("firstName"))
                .andExpect(jsonPath("$.errors[0].message").value("Le prénom est obligatoire."))
                .andExpect(jsonPath("$.erreurs").doesNotExist());
    }

    @Test
    void invalidPhoneInContactUpdateReturns422() throws Exception {
        mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch("/api/students/me")
                        .with(bearer(USER_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"phone\":\"abc\",\"address\":\"Douala\"}"))
                .andExpect(status().isUnprocessableEntity())
                .andExpect(jsonPath("$.errors[0].field").value("phone"))
                .andExpect(jsonPath("$.errors[0].message").value("Le format du téléphone est invalide."));
    }

    @Test
    void duplicateProfileReturns409WithContractCode() throws Exception {
        when(service.createProfile(any(ProfileRequest.class), any()))
                .thenThrow(ApiException.conflict("PROFILE_EXISTS", "Un profil existe déjà."));

        mvc.perform(post("/api/students/profile")
                        .with(bearer(USER_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"firstName\":\"Amina\",\"lastName\":\"MANGA\"}"))
                .andExpect(status().isConflict())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("PROFILE_ALREADY_EXISTS"));
    }

    @Test
    void anotherStudentsProfileReturns403ProblemDetail() throws Exception {
        when(service.getProfile(eq(UUID.fromString(OTHER_USER_ID)), any()))
                .thenThrow(ApiException.forbidden("Vous ne pouvez consulter que votre propre profil."));

        mvc.perform(get("/api/students/{userId}", OTHER_USER_ID)
                        .with(bearer(USER_ID, "STUDENT")))
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("FORBIDDEN"));
    }

    @Test
    void malformedJsonReturns400Not422() throws Exception {
        mvc.perform(post("/api/students/profile")
                        .with(bearer(USER_ID, "STUDENT"))
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.title").value("INVALID_REQUEST"));
    }

    @Test
    void unsupportedMethodReturns405InsteadOf500() throws Exception {
        mvc.perform(delete("/api/students/me")
                        .with(bearer(USER_ID, "STUDENT")))
                .andExpect(status().isMethodNotAllowed())
                .andExpect(content().contentTypeCompatibleWith("application/problem+json"))
                .andExpect(jsonPath("$.title").value("METHOD_NOT_ALLOWED"));
    }
}
