
package cm.univ.paiements.exception;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.MissingRequestHeaderException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

@RestControllerAdvice
public class GlobalExceptionHandler {

    /**
     * Gere les erreurs de validation des donnees recues.
     */
    @ExceptionHandler(MethodArgumentNotValidException.class)
    public ResponseEntity<Map<String, Object>> handleValidation(
            MethodArgumentNotValidException exception) {

        Map<String, Object> errors = new LinkedHashMap<>();

        exception.getBindingResult().getFieldErrors().forEach(error ->
                errors.put(error.getField(), error.getDefaultMessage())
        );

        return buildResponse(
                HttpStatus.BAD_REQUEST,
                "Les donnees transmises sont invalides.",
                errors
        );
    }

    /**
     * Gere les erreurs liees aux parametres HTTP obligatoires.
     */
    @ExceptionHandler(MissingRequestHeaderException.class)
    public ResponseEntity<Map<String, Object>> handleMissingHeader(
            MissingRequestHeaderException exception) {

        return buildResponse(
                HttpStatus.BAD_REQUEST,
                "L'en-tete obligatoire est manquant : "
                        + exception.getHeaderName(),
                null
        );
    }

    /**
     * Gere les regles metier non respectees.
     */
    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, Object>> handleIllegalArgument(
            IllegalArgumentException exception) {

        return buildResponse(
                HttpStatus.BAD_REQUEST,
                exception.getMessage(),
                null
        );
    }

    /**
     * Gere les conflits lies a la reutilisation
     * d'une cle d'idempotence.
     */
    @ExceptionHandler(IdempotencyConflictException.class)
    public ResponseEntity<Map<String, Object>> handleIdempotencyConflict(
            IdempotencyConflictException exception) {

        return buildResponse(
                HttpStatus.CONFLICT,
                exception.getMessage(),
                null
        );
    }

    /**
     * Gere les operations de paiement incompatibles
     * avec les regles metier.
     */
    @ExceptionHandler(InvalidPaymentOperationException.class)
    public ResponseEntity<Map<String, Object>> handleInvalidPaymentOperation(
            InvalidPaymentOperationException exception) {

        return buildResponse(
                HttpStatus.CONFLICT,
                exception.getMessage(),
                null
        );
    }

    /**
     * Gere les conflits avec les contraintes de la base de donnees.
     */
    @ExceptionHandler(DataIntegrityViolationException.class)
    public ResponseEntity<Map<String, Object>> handleDataIntegrity(
            DataIntegrityViolationException exception) {

        return buildResponse(
                HttpStatus.CONFLICT,
                "Une operation similaire existe deja ou viole une contrainte.",
                null
        );
    }

    /**
     * Gere les signatures HMAC invalides des callbacks.
     */
    @ExceptionHandler(InvalidCallbackSignatureException.class)
    public ResponseEntity<Map<String, Object>> handleInvalidSignature(
            InvalidCallbackSignatureException exception) {

        return buildResponse(
                HttpStatus.FORBIDDEN,
                exception.getMessage(),
                null
        );
    }

    /**
     * Gere les paiements introuvables.
     */
    @ExceptionHandler(PaymentNotFoundException.class)
    public ResponseEntity<Map<String, Object>> handlePaymentNotFound(
            PaymentNotFoundException exception) {

        return buildResponse(
                HttpStatus.NOT_FOUND,
                exception.getMessage(),
                null
        );
    }

    /**
     * Construit une reponse d'erreur uniforme.
     */
    private ResponseEntity<Map<String, Object>> buildResponse(
            HttpStatus status,
            String message,
            Map<String, Object> details) {

        Map<String, Object> body = new LinkedHashMap<>();

        body.put("timestamp", LocalDateTime.now());
        body.put("status", status.value());
        body.put("error", status.getReasonPhrase());
        body.put("message", message);

        if (details != null && !details.isEmpty()) {
            body.put("details", details);
        }

        return ResponseEntity.status(status).body(body);
    }
}
