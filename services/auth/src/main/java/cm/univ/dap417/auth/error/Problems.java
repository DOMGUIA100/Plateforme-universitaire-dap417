package cm.univ.dap417.auth.error;

import cm.univ.dap417.auth.web.CorrelationIdFilter;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.MDC;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;

import java.util.List;

/** Construit le format d'erreur unique du contrat (Problem : RFC 9457 + path, correlationId, errors). */
public final class Problems {

    private Problems() {
    }

    public static ProblemDetail of(HttpStatusCode status, String code, String detail, String path,
                                   List<FieldErrorItem> errors) {
        ProblemDetail problem = ProblemDetail.forStatusAndDetail(status, detail);
        problem.setTitle(code);
        problem.setProperty("path", path);
        problem.setProperty("correlationId", currentCorrelationId());
        problem.setProperty("errors", errors == null ? List.of() : errors);
        return problem;
    }

    public static ProblemDetail of(HttpStatusCode status, String code, String detail, HttpServletRequest request) {
        return of(status, code, detail, request.getRequestURI(), List.of());
    }

    private static String currentCorrelationId() {
        String id = MDC.get(CorrelationIdFilter.MDC_KEY);
        return id == null ? "" : id;
    }
}
