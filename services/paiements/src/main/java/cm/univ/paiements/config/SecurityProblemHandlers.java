
package cm.univ.paiements.config;

import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

import org.slf4j.MDC;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.security.web.AuthenticationEntryPoint;
import org.springframework.security.web.access.AccessDeniedHandler;
import org.springframework.stereotype.Component;

import java.io.IOException;
import java.net.URI;
import java.util.List;

@Component
public class SecurityProblemHandlers {

    private final ObjectMapper mapper;

    public SecurityProblemHandlers(ObjectMapper mapper) {
        this.mapper = mapper;
    }

    public AuthenticationEntryPoint authenticationEntryPoint() {
        return (request, response, exception) ->
                write(
                        request,
                        response,
                        HttpStatus.UNAUTHORIZED,
                        "UNAUTHORIZED",
                        "Un jeton d'accès valide est requis."
                );
    }

    public AccessDeniedHandler accessDeniedHandler() {
        return (request, response, exception) ->
                write(
                        request,
                        response,
                        HttpStatus.FORBIDDEN,
                        "FORBIDDEN",
                        "Vous n'avez pas les droits nécessaires pour effectuer cette opération."
                );
    }

    private void write(
            HttpServletRequest request,
            HttpServletResponse response,
            HttpStatus status,
            String code,
            String detail
    ) throws IOException {

        ProblemDetail problem = ProblemDetail.forStatus(status);

        problem.setTitle(code);
        problem.setDetail(detail);
        problem.setInstance(URI.create(request.getRequestURI()));

        problem.setProperty("code", code);
        problem.setProperty("path", request.getRequestURI());

        String correlationId = MDC.get("correlationId");

        if (correlationId == null || correlationId.isBlank()) {
            correlationId = request.getHeader("X-Correlation-Id");
        }

        if (correlationId == null || correlationId.isBlank()) {
            correlationId = response.getHeader("X-Correlation-Id");
        }

        problem.setProperty(
                "correlationId",
                correlationId == null ? "" : correlationId
        );

        problem.setProperty("errors", List.of());

        response.setStatus(status.value());
        response.setContentType(MediaType.APPLICATION_PROBLEM_JSON_VALUE);

        mapper.writeValue(response.getOutputStream(), problem);
    }
}
