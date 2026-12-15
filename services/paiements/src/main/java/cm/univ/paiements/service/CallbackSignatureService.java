
package cm.univ.paiements.service;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.HexFormat;

@Service
public class CallbackSignatureService {

    private static final String HMAC_ALGORITHM = "HmacSHA256";

    @Value("${payment.callback.secret}")
    private String callbackSecret;

    public boolean verifySignature(String payload, String receivedSignature) {

        if (payload == null || receivedSignature == null
                || receivedSignature.isBlank()
                || callbackSecret == null || callbackSecret.isBlank()) {
            return false;
        }

        try {
            Mac mac = Mac.getInstance(HMAC_ALGORITHM);

            SecretKeySpec secretKey = new SecretKeySpec(
                    callbackSecret.getBytes(StandardCharsets.UTF_8),
                    HMAC_ALGORITHM
            );

            mac.init(secretKey);

            byte[] expectedBytes = mac.doFinal(
                    payload.getBytes(StandardCharsets.UTF_8)
            );

            String expectedSignature = HexFormat.of()
                    .formatHex(expectedBytes);

            return MessageDigest.isEqual(
                    expectedSignature.getBytes(StandardCharsets.US_ASCII),
                    receivedSignature.trim()
                            .toLowerCase()
                            .getBytes(StandardCharsets.US_ASCII)
            );

        } catch (Exception exception) {
            throw new IllegalStateException(
                    "Erreur lors de la vérification de la signature HMAC.",
                    exception
            );
        }
    }
}
