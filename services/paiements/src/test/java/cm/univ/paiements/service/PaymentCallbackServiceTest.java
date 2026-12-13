
package cm.univ.paiements.service;

import cm.univ.paiements.entity.Payment;
import cm.univ.paiements.entity.PaymentCallback;
import cm.univ.paiements.entity.PaymentStatus;
import cm.univ.paiements.exception.InvalidCallbackSignatureException;
import cm.univ.paiements.exception.PaymentNotFoundException;
import cm.univ.paiements.repository.PaymentCallbackRepository;
import cm.univ.paiements.repository.PaymentRepository;

import com.fasterxml.jackson.databind.ObjectMapper;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;

import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentCallbackServiceTest {

    @Mock
    private PaymentCallbackRepository callbackRepository;

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private CallbackSignatureService signatureService;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    private PaymentCallbackService service;

    private ObjectMapper objectMapper;

    private static final UUID ENROLLMENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000010");
    private static final UUID STUDENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000020");

    private final String signature = "signature-test";
    private final String paymentRef = "PAY-123456789";

    @BeforeEach
    void setUp() {
        objectMapper = new ObjectMapper();

        service = new PaymentCallbackService(
                callbackRepository,
                paymentRepository,
                signatureService,
                objectMapper,
                eventPublisher
        );
    }

    @Test
    void shouldConfirmPaymentWhenCallbackIsAccepted() throws Exception {
        Payment payment = createPendingPayment();

        String payload = """
                {
                    "paymentRef": "PAY-123456789",
                    "status": "ACCEPTED",
                    "operatorTxId": "TX-987654"
                }
                """;

        when(signatureService.verifySignature(payload, signature))
                .thenReturn(true);

        when(paymentRepository.findByPaymentRefForUpdate(paymentRef))
                .thenReturn(Optional.of(payment));

        service.processCallback(payload, signature);

        assertEquals(PaymentStatus.CONFIRME, payment.getStatus());
        assertEquals("TX-987654", payment.getOperatorTxId());

        verify(callbackRepository).save(any(PaymentCallback.class));

        ArgumentCaptor<PaymentNotificationEvent> captor =
                ArgumentCaptor.forClass(PaymentNotificationEvent.class);

        verify(eventPublisher).publishEvent(captor.capture());

        assertEquals(STUDENT_ID, captor.getValue().studentUserId());
        assertEquals("PAYMENT_CONFIRMED", captor.getValue().eventType());
    }

    @Test
    void shouldFailPaymentWhenCallbackIsDeclined() throws Exception {
        Payment payment = createPendingPayment();

        String payload = """
                {
                    "paymentRef": "PAY-123456789",
                    "status": "DECLINED",
                    "operatorTxId": "TX-987654"
                }
                """;

        when(signatureService.verifySignature(payload, signature))
                .thenReturn(true);

        when(paymentRepository.findByPaymentRefForUpdate(paymentRef))
                .thenReturn(Optional.of(payment));

        service.processCallback(payload, signature);

        assertEquals(PaymentStatus.ECHOUE, payment.getStatus());

        verify(callbackRepository).save(any(PaymentCallback.class));

        ArgumentCaptor<PaymentNotificationEvent> captor =
                ArgumentCaptor.forClass(PaymentNotificationEvent.class);

        verify(eventPublisher).publishEvent(captor.capture());

        assertEquals(STUDENT_ID, captor.getValue().studentUserId());
        assertEquals("PAYMENT_FAILED", captor.getValue().eventType());
    }

    @Test
    void shouldIgnoreCallbackWhenPaymentIsAlreadyFinal() throws Exception {
        Payment payment = createPendingPayment();
        payment.setStatus(PaymentStatus.CONFIRME);

        String payload = """
                {
                    "paymentRef": "PAY-123456789",
                    "status": "DECLINED",
                    "operatorTxId": "TX-987654"
                }
                """;

        when(signatureService.verifySignature(payload, signature))
                .thenReturn(true);

        when(paymentRepository.findByPaymentRefForUpdate(paymentRef))
                .thenReturn(Optional.of(payment));

        service.processCallback(payload, signature);

        assertEquals(PaymentStatus.CONFIRME, payment.getStatus());

        ArgumentCaptor<PaymentCallback> captor =
                ArgumentCaptor.forClass(PaymentCallback.class);

        verify(callbackRepository).save(captor.capture());

        assertTrue(captor.getValue().isIgnoredBecauseFinal());
        assertTrue(captor.getValue().isSignatureValid());

        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldRejectInvalidSignature() {
        String payload = """
                {
                    "paymentRef": "PAY-123456789",
                    "status": "ACCEPTED",
                    "operatorTxId": "TX-987654"
                }
                """;

        when(signatureService.verifySignature(payload, signature))
                .thenReturn(false);

        assertThrows(
                InvalidCallbackSignatureException.class,
                () -> service.processCallback(payload, signature)
        );

        verifyNoInteractions(paymentRepository, callbackRepository, eventPublisher);
    }

    @Test
    void shouldThrowWhenPaymentDoesNotExist() {
        String payload = """
                {
                    "paymentRef": "PAY-123456789",
                    "status": "ACCEPTED",
                    "operatorTxId": "TX-987654"
                }
                """;

        when(signatureService.verifySignature(payload, signature))
                .thenReturn(true);

        when(paymentRepository.findByPaymentRefForUpdate(paymentRef))
                .thenReturn(Optional.empty());

        assertThrows(
                PaymentNotFoundException.class,
                () -> service.processCallback(payload, signature)
        );

        verify(callbackRepository, never()).save(any());
        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldRejectUnknownOperatorStatus() {
        String payload = """
                {
                    "paymentRef": "PAY-123456789",
                    "status": "UNKNOWN",
                    "operatorTxId": "TX-987654"
                }
                """;

        when(signatureService.verifySignature(payload, signature))
                .thenReturn(true);

        assertThrows(
                IllegalArgumentException.class,
                () -> service.processCallback(payload, signature)
        );

        verifyNoInteractions(paymentRepository, callbackRepository, eventPublisher);
    }

    @Test
    void shouldRejectInvalidJson() {
        String payload = "{ invalid-json }";

        when(signatureService.verifySignature(payload, signature))
                .thenReturn(true);

        assertThrows(
                IllegalArgumentException.class,
                () -> service.processCallback(payload, signature)
        );

        verifyNoInteractions(paymentRepository, callbackRepository, eventPublisher);
    }

    private Payment createPendingPayment() {
        Payment payment = new Payment();

        payment.setPaymentRef(paymentRef);
        payment.setEnrollmentId(ENROLLMENT_ID);
        payment.setStudentUserId(STUDENT_ID);
        payment.setIdempotencyKey("IDEMPOTENCY-123");
        payment.setStatus(PaymentStatus.EN_ATTENTE);

        return payment;
    }
}
