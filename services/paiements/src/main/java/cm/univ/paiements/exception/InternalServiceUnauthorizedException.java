package cm.univ.paiements.exception;

public class InternalServiceUnauthorizedException extends RuntimeException {

    public InternalServiceUnauthorizedException(String message) {
        super(message);
    }
}