package cm.univ.dap417.auth.error;

import org.springframework.http.HttpStatus;

import java.util.List;

/**
 * Erreur métier prévue, traduite en Problem par {@link GlobalExceptionHandler}.
 * {@code code} devient le {@code title} (code stable en majuscules) ; le message est en français.
 */
public class ApiException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final List<FieldErrorItem> errors;

    public ApiException(HttpStatus status, String code, String detail) {
        this(status, code, detail, List.of());
    }

    public ApiException(HttpStatus status, String code, String detail, List<FieldErrorItem> errors) {
        super(detail);
        this.status = status;
        this.code = code;
        this.errors = List.copyOf(errors);
    }

    public HttpStatus status() { return status; }
    public String code() { return code; }
    public List<FieldErrorItem> errors() { return errors; }
}
