package cm.univ.paiements.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.time.Duration;
import java.time.Instant;
import java.util.HexFormat;

/**
 * Signature des rappels de l'opérateur (CONVENTIONS §4) :
 * {@code X-Signature = hex(HMAC-SHA256(secret, X-Timestamp + "." + corps brut))}, refusée au-delà de 5 minutes.
 * Comparaison en temps constant. Reprend le CallbackSignatureService de M3, avec l'horodatage du contrat.
 */
@Component
public class CallbackSignature {
    private static final String ALGORITHM = "HmacSHA256";
    private final byte[] secret;
    private final Duration maxAge;

    public CallbackSignature(@Value("${payment.callback.secret}") String secret,
                             @Value("${payment.callback.max-age:PT5M}") Duration maxAge) {
        if (secret == null || secret.length() < 16) {
            throw new IllegalStateException("PAYMENT_CALLBACK_SECRET doit compter au moins 16 caractères.");
        }
        this.secret = secret.getBytes(StandardCharsets.UTF_8);
        this.maxAge = maxAge;
    }

    public String sign(long timestamp, String body) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(new SecretKeySpec(secret, ALGORITHM));
            byte[] digest = mac.doFinal((timestamp + "." + body).getBytes(StandardCharsets.UTF_8));
            return HexFormat.of().formatHex(digest);
        } catch (GeneralSecurityException e) {
            throw new IllegalStateException("HMAC-SHA256 indisponible.", e);
        }
    }

    /** Vrai si la signature correspond et que l'horodatage a moins de {@code maxAge} (dans un sens ou dans l'autre). */
    public boolean isValid(String timestamp, String signature, String body, Instant now) {
        if (timestamp == null || signature == null || body == null) return false;
        long seconds;
        try {
            seconds = Long.parseLong(timestamp.strip());
        } catch (NumberFormatException e) {
            return false;
        }
        if (Duration.between(Instant.ofEpochSecond(seconds), now).abs().compareTo(maxAge) > 0) return false;
        byte[] expected = sign(seconds, body).getBytes(StandardCharsets.US_ASCII);
        byte[] received = signature.strip().toLowerCase().getBytes(StandardCharsets.US_ASCII);
        return MessageDigest.isEqual(expected, received);
    }
}
