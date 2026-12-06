package cm.univ.dap417.auth.error;

import com.fasterxml.jackson.databind.exc.InvalidFormatException;
import com.fasterxml.jackson.databind.exc.MismatchedInputException;
import jakarta.servlet.http.HttpServletRequest;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.ServletWebRequest;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.method.annotation.HandlerMethodValidationException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;

/**
 * Toutes les erreurs sortent au format Problem du contrat (N4) :
 * code stable en {@code title}, message français en {@code detail}, jamais de détail technique.
 */
@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);

    /** Code et message pour les erreurs techniques standard de Spring MVC. */
    private static final Map<Integer, String[]> STANDARD = Map.of(
            400, new String[]{"BAD_REQUEST", "La requête est mal formée."},
            404, new String[]{"NOT_FOUND", "Ressource introuvable."},
            405, new String[]{"METHOD_NOT_ALLOWED", "Méthode non autorisée sur cette ressource."},
            406, new String[]{"NOT_ACCEPTABLE", "Format de réponse non disponible."},
            415, new String[]{"UNSUPPORTED_MEDIA_TYPE", "Le corps de la requête doit être du JSON."});

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ProblemDetail> handleApi(ApiException ex, HttpServletRequest request) {
        return ResponseEntity.status(ex.status())
                .body(Problems.of(ex.status(), ex.code(), ex.getMessage(), request.getRequestURI(), ex.errors()));
    }

    /** Course entre deux inscriptions avec la même adresse : l'index unique tranche. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> handleIntegrity(DataIntegrityViolationException ex, HttpServletRequest request) {
        if (String.valueOf(ex.getMostSpecificCause().getMessage()).contains("ux_user_accounts_email")) {
            return handleApi(new ApiException(HttpStatus.CONFLICT, "EMAIL_ALREADY_USED",
                    "Un compte existe déjà avec cette adresse e-mail."), request);
        }
        return handleUnexpected(ex, request);
    }

    @ExceptionHandler(MethodArgumentTypeMismatchException.class)
    ResponseEntity<ProblemDetail> handleTypeMismatch(MethodArgumentTypeMismatchException ex, HttpServletRequest request) {
        return ResponseEntity.badRequest().body(Problems.of(HttpStatus.BAD_REQUEST, "INVALID_PARAMETER",
                "Paramètre « " + ex.getName() + " » invalide.", request.getRequestURI(),
                List.of(new FieldErrorItem(ex.getName(), "Valeur invalide."))));
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> handleUnexpected(Exception ex, HttpServletRequest request) {
        log.error("Erreur inattendue sur {}", request.getRequestURI(), ex);
        return ResponseEntity.internalServerError().body(Problems.of(HttpStatus.INTERNAL_SERVER_ERROR,
                "INTERNAL_ERROR", "Une erreur inattendue est survenue. Réessayez plus tard.", request));
    }

    /** Validation des champs : 422 (cahier §7.2), une entrée par champ en erreur. */
    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex, HttpHeaders headers,
                                                                  HttpStatusCode status, WebRequest request) {
        Map<String, FieldErrorItem> byField = new LinkedHashMap<>();
        ex.getBindingResult().getFieldErrors().forEach(e ->
                byField.putIfAbsent(e.getField(), new FieldErrorItem(e.getField(), e.getDefaultMessage())));
        return validation(List.copyOf(byField.values()), request);
    }

    @Override
    protected ResponseEntity<Object> handleHandlerMethodValidationException(HandlerMethodValidationException ex,
                                                                            HttpHeaders headers, HttpStatusCode status,
                                                                            WebRequest request) {
        List<FieldErrorItem> errors = ex.getParameterValidationResults().stream()
                .flatMap(r -> r.getResolvableErrors().stream()
                        .map(e -> new FieldErrorItem(r.getMethodParameter().getParameterName(), e.getDefaultMessage())))
                .toList();
        return validation(errors, request);
    }

    /** Une valeur hors énumération (rôle inconnu) est une erreur de champ : 422 ; un JSON illisible : 400. */
    @Override
    protected ResponseEntity<Object> handleHttpMessageNotReadable(HttpMessageNotReadableException ex, HttpHeaders headers,
                                                                  HttpStatusCode status, WebRequest request) {
        if (ex.getCause() instanceof InvalidFormatException invalid && invalid.getTargetType() != null
                && invalid.getTargetType().isEnum() && !invalid.getPath().isEmpty()) {
            String field = invalid.getPath().getLast().getFieldName();
            String allowed = Arrays.stream(invalid.getTargetType().getEnumConstants())
                    .map(String::valueOf).collect(Collectors.joining(", "));
            return validation(List.of(new FieldErrorItem(field, "Valeur attendue : " + allowed + ".")), request);
        }
        if (ex.getCause() instanceof MismatchedInputException mismatched && !mismatched.getPath().isEmpty()) {
            String field = mismatched.getPath().getLast().getFieldName();
            return validation(List.of(new FieldErrorItem(field, "Type de valeur invalide.")), request);
        }
        ProblemDetail body = Problems.of(HttpStatus.BAD_REQUEST, "MALFORMED_JSON",
                "Le corps de la requête n'est pas un JSON valide.", path(request), List.of());
        return ResponseEntity.badRequest().body(body);
    }

    /** Toutes les autres exceptions standard de Spring MVC : même format, sans message technique. */
    @Override
    protected ResponseEntity<Object> handleExceptionInternal(Exception ex, Object body, HttpHeaders headers,
                                                             HttpStatusCode statusCode, WebRequest request) {
        String[] standard = STANDARD.getOrDefault(statusCode.value(),
                new String[]{"HTTP_" + statusCode.value(), "La requête n'a pas pu être traitée."});
        ProblemDetail problem = Problems.of(statusCode, standard[0], standard[1], path(request), List.of());
        return ResponseEntity.status(statusCode).headers(headers).body(problem);
    }

    private ResponseEntity<Object> validation(List<FieldErrorItem> errors, WebRequest request) {
        ProblemDetail body = Problems.of(HttpStatus.UNPROCESSABLE_ENTITY, "VALIDATION_ERROR",
                "Certains champs sont invalides.", path(request), errors);
        return ResponseEntity.unprocessableEntity().body(body);
    }

    private static String path(WebRequest request) {
        return request instanceof ServletWebRequest servlet ? servlet.getRequest().getRequestURI() : "";
    }
}
