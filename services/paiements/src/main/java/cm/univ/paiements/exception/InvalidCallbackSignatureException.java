package cm.univ.paiements.exception;

public class InvalidCallbackSignatureException extends RuntimeException {

    public InvalidCallbackSignatureException(String message) {
        super(message);
    }
}