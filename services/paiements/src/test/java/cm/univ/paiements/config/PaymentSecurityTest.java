
package cm.univ.paiements.config;

import cm.univ.paiements.service.PaymentCallbackService;
import cm.univ.paiements.service.PaymentService;

import org.junit.jupiter.api.Test;

import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.oauth2.jwt.BadJwtException;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.security.oauth2.jwt.JwtDecoder;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.UUID;

import static org.mockito.Mockito.when;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest
@AutoConfigureMockMvc
@Import({
        JwtSecurityConfiguration.class,
        SecurityProblemHandlers.class,
        CorrelationIdFilter.class
})
class PaymentSecurityTest {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private JwtDecoder jwtDecoder;

    @MockitoBean
    private PaymentService paymentService;

    @MockitoBean
    private PaymentCallbackService paymentCallbackService;

    @Test
    void shouldReturn401WhenJwtIsMissing() throws Exception {

        mockMvc.perform(get("/api/payments/my"))
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(
                        MediaType.APPLICATION_PROBLEM_JSON
                ))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"))
                .andExpect(jsonPath("$.path").value("/api/payments/my"))
                .andExpect(jsonPath("$.errors").isArray())
                .andExpect(header().exists("X-Correlation-Id"));
    }

    @Test
    void shouldReturn401WhenJwtIsInvalid() throws Exception {

        when(jwtDecoder.decode("invalid-token"))
                .thenThrow(new BadJwtException("JWT invalide."));

        mockMvc.perform(
                        get("/api/payments/my")
                                .header(
                                        "Authorization",
                                        "Bearer invalid-token"
                                )
                )
                .andExpect(status().isUnauthorized())
                .andExpect(content().contentTypeCompatibleWith(
                        MediaType.APPLICATION_PROBLEM_JSON
                ))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void shouldReturn403WhenUserHasWrongRole() throws Exception {

        String token = "student-token";

        Jwt jwt = Jwt.withTokenValue(token)
                .header("alg", "RS256")
                .subject(UUID.randomUUID().toString())
                .claim("email", "student@test.local")
                .claim("role", "INSCRIPTION_AGENT")
                .issuedAt(Instant.now())
                .expiresAt(Instant.now().plusSeconds(300))
                .build();

        when(jwtDecoder.decode(token)).thenReturn(jwt);

        mockMvc.perform(
                        get("/api/payments/my")
                                .header(
                                        "Authorization",
                                        "Bearer " + token
                                )
                )
                .andExpect(status().isForbidden())
                .andExpect(content().contentTypeCompatibleWith(
                        MediaType.APPLICATION_PROBLEM_JSON
                ))
                .andExpect(jsonPath("$.code").value("FORBIDDEN"))
                .andExpect(jsonPath("$.errors").isArray());
    }

    @Test
    void shouldPreserveValidCorrelationIdInUnauthorizedResponse()
            throws Exception {

        String correlationId = "dap417-test-001";

        mockMvc.perform(
                        get("/api/payments/my")
                                .header("X-Correlation-Id", correlationId)
                )
                .andExpect(status().isUnauthorized())
                .andExpect(header().string(
                        "X-Correlation-Id",
                        correlationId
                ))
                .andExpect(jsonPath("$.correlationId").value(correlationId));
    }
}
