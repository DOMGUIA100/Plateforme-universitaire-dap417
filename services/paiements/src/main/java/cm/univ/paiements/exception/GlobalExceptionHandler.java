
package cm.univ.paiements.exception;

import jakarta.servlet.http.HttpServletRequest;

import org.slf4j.MDC;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.net.URI;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<ProblemDetail> handleValidation(
            MethodArgumentNotValidException exception,
            HttpServletRequest request) {

        List<Map<String, String>> errors = new ArrayList<>();

        exception.getBindingResult().getFieldErrors().forEach(error -> {
            Map<String, String> fieldError = new LinkedHashMap<>();
            fieldError.put("field", error.getField());
            fieldError.put("message", error.getDefaultMessage());
            errors.add(fieldError);
        });

        return buildResponse(
                HttpStatus.BAD_REQUEST,
                "VALIDATION_ERROR",
                "Les données transmises sont invalides.",
                errors,
                request
        );
    }

    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<ProblemDetail> handleMissingHeader(
            MissingRequestHeaderException exception,
            HttpServletRequest request) {

        if ("X-Internal-Service-Token".equals(
                exception.getHeaderName())) {

            return buildResponse(
                    HttpStatus.FORBIDDEN,
                    "FORBIDDEN",
                    "Accès interne refusé.",
                    List.of(),
                    request
            );
        }

        return buildResponse(
                HttpStatus.BAD_REQUEST,
                "MISSING_HEADER",
                "L'en-tête obligatoire est manquant : "
                        + exception.getHeaderName(),
                List.of(),
                request
        );
    }

    @ExceptionHandler(InternalServiceUnauthorizedException.class)
    public ResponseEntity<ProblemDetail> handleInternalUnauthorized(
            InternalServiceUnauthorizedException exception,
            HttpServletRequest request) {

        return buildResponse(
                HttpStatus.FORBIDDEN,
                "FORBIDDEN",
                "Accès interne refusé.",
                List.of(),
                request
        );
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<ProblemDetail> handleIllegalArgument(
            IllegalArgumentException exception,
            HttpServletRequest request) {

        return buildResponse(
                HttpStatus.BAD_REQUEST,
                "INVALID_ARGUMENT",
                exception.getMessage(),
                List.of(),
                request
        );
    }

    @ExceptionHandler(IdempotencyConflictException.class)
    public ResponseEntity<ProblemDetail> handleIdempotencyConflict(
            IdempotencyConflictException exception,
            HttpServletRequest request) {

        return buildResponse(
                HttpStatus.CONFLICT,
                "IDEMPOTENCY_CONFLICT",
                exception.getMessage(),
                List.of(),
                request
        );
    }

    @ExceptionHandler(InvalidPaymentOperationException.class)
    public ResponseEntity<ProblemDetail> handleInvalidPaymentOperation(
            InvalidPaymentOperationException exception,
            HttpServletRequest request) {

        return buildResponse(
                HttpStatus.CONFLICT,
                "INVALID_PAYMENT_OPERATION",
                exception.getMessage(),
                List.of(),
                request
        );
    }

    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<ProblemDetail> handleDataIntegrity(
            DataIntegrityViolationException exception,
            HttpServletRequest request) {

        return buildResponse(
                HttpStatus.CONFLICT,
                "DATA_INTEGRITY_CONFLICT",
                "Une opération similaire existe déjà ou viole une contrainte.",
                List.of(),
                request
        );
    }

    @ExceptionHandler(InvalidCallbackSignatureException.class)
    public ResponseEntity<ProblemDetail> handleInvalidSignature(
            InvalidCallbackSignatureException exception,
            HttpServletRequest request) {

        return buildResponse(
                HttpStatus.FORBIDDEN,
                "INVALID_CALLBACK_SIGNATURE",
                exception.getMessage(),
                List.of(),
                request
        );
    }

    @ExceptionHandler(PaymentNotFoundException.class)
    public ResponseEntity<ProblemDetail> handlePaymentNotFound(
            PaymentNotFoundException exception,
            HttpServletRequest request) {

        return buildResponse(
                HttpStatus.NOT_FOUND,
                "PAYMENT_NOT_FOUND",
                exception.getMessage(),
                List.of(),
                request
        );
    }

    private ResponseEntity<ProblemDetail> buildResponse(
            HttpStatus status,
            String code,
            String detail,
            List<Map<String, String>> errors,
            HttpServletRequest request) {

        ProblemDetail problem = ProblemDetail.forStatus(status);

        problem.setTitle(code);
        problem.setDetail(
                detail == null || detail.isBlank()
                        ? status.getReasonPhrase()
                        : detail
        );
        problem.setInstance(URI.create(request.getRequestURI()));

        problem.setProperty("code", code);
        problem.setProperty("path", request.getRequestURI());

        String correlationId = MDC.get("correlationId");

        if (correlationId == null || correlationId.isBlank()) {
            correlationId = request.getHeader("X-Correlation-Id");
        }

        problem.setProperty(
                "correlationId",
                correlationId == null ? "" : correlationId
        );

        problem.setProperty(
                "errors",
                errors == null ? List.of() : errors
        );

        return ResponseEntity
                .status(status)
                .contentType(MediaType.APPLICATION_PROBLEM_JSON)
                .body(problem);
    }
}
