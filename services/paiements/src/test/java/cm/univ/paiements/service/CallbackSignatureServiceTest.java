package cm.univ.paiements.service;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import java.nio.charset.StandardCharsets;
import java.util.HexFormat;

import static org.junit.jupiter.api.Assertions.*;

class CallbackSignatureServiceTest {

    private CallbackSignatureService service;

    private final String testSecret = "secret-de-test-uniquement";
    private final String payload = """
            {"paymentRef":"PAY-123456789","status":"ACCEPTED","operatorTxId":"TX-987654"}
            """;

    @BeforeEach
    void setUp() {
        service = new CallbackSignatureService();

        ReflectionTestUtils.setField(
                service,
                "callbackSecret",
                testSecret
        );
    }

    @Test
    void shouldAcceptValidSignature() throws Exception {
        String signature = generateSignature(payload);

        assertTrue(service.verifySignature(payload, signature));
    }

    @Test
    void shouldRejectInvalidSignature() {
        assertFalse(service.verifySignature(payload, "signature-invalide"));
    }

    @Test
    void shouldRejectNullPayload() {
        assertFalse(service.verifySignature(null, "signature"));
    }

    @Test
    void shouldRejectNullSignature() {
        assertFalse(service.verifySignature(payload, null));
    }

    @Test
    void shouldRejectBlankSignature() {
        assertFalse(service.verifySignature(payload, "   "));
    }

    @Test
    void shouldAcceptUppercaseSignature() throws Exception {
        String signature = generateSignature(payload).toUpperCase();

        assertTrue(service.verifySignature(payload, signature));
    }

    private String generateSignature(String content) throws Exception {
        Mac mac = Mac.getInstance("HmacSHA256");

        SecretKeySpec key = new SecretKeySpec(
                testSecret.getBytes(StandardCharsets.UTF_8),
                "HmacSHA256"
        );

        mac.init(key);

        return HexFormat.of().formatHex(
                mac.doFinal(content.getBytes(StandardCharsets.UTF_8))
        );
    }
}
