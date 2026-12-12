
package cm.univ.paiements.service;

import cm.univ.paiements.dto.CreatePaymentRequest;
import cm.univ.paiements.dto.PaymentCreationResult;
import cm.univ.paiements.entity.Payment;
import cm.univ.paiements.entity.PaymentChannel;
import cm.univ.paiements.entity.PaymentStatus;
import cm.univ.paiements.exception.IdempotencyConflictException;
import cm.univ.paiements.exception.InvalidPaymentOperationException;
import cm.univ.paiements.repository.PaymentRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;

import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private PaymentRepository paymentRepository;

    private PaymentService service;

    private CreatePaymentRequest request;

    private static final UUID ENROLLMENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000010");
    private static final UUID STUDENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000020");
    private static final UUID AGENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000050");

    private final String idempotencyKey = "IDEMPOTENCY-TEST-001";

    @BeforeEach
    void setUp() {
        service = new PaymentService(paymentRepository);

        request = new CreatePaymentRequest();
        request.setEnrollmentId(ENROLLMENT_ID);
        request.setStudentUserId(STUDENT_ID);
        request.setAmount(new BigDecimal("15000.00"));
        request.setChannel(PaymentChannel.MOBILE_MONEY);
    }

    @Test
    void shouldCreatePaymentSuccessfully() {
        Payment payment = createPayment();

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), eq(ENROLLMENT_ID), eq(STUDENT_ID),
                eq(idempotencyKey), eq(new BigDecimal("15000.00")),
                eq("MOBILE_MONEY")
        )).thenReturn(1);

        when(paymentRepository.findByIdempotencyKey(idempotencyKey))
                .thenReturn(Optional.of(payment));

        PaymentCreationResult result =
                service.createPayment(request, idempotencyKey);

        assertTrue(result.created());
        assertEquals(payment, result.payment());

        verify(paymentRepository).insertIfIdempotencyKeyNotExists(
                anyString(), eq(ENROLLMENT_ID), eq(STUDENT_ID),
                eq(idempotencyKey), eq(new BigDecimal("15000.00")),
                eq("MOBILE_MONEY")
        );
    }

    @Test
    void shouldReturnExistingPaymentForRepeatedRequest() {
        Payment payment = createPayment();

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), any(UUID.class), any(UUID.class),
                eq(idempotencyKey), any(BigDecimal.class), anyString()
        )).thenReturn(0);

        when(paymentRepository.findByIdempotencyKey(idempotencyKey))
                .thenReturn(Optional.of(payment));

        PaymentCreationResult result =
                service.createPayment(request, idempotencyKey);

        assertFalse(result.created());
        assertEquals(payment, result.payment());
    }

    @Test
    void shouldRejectSameKeyWithDifferentAmount() {
        Payment payment = createPayment();

        request.setAmount(new BigDecimal("20000.00"));

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), any(UUID.class), any(UUID.class),
                eq(idempotencyKey), any(BigDecimal.class), anyString()
        )).thenReturn(0);

        when(paymentRepository.findByIdempotencyKey(idempotencyKey))
                .thenReturn(Optional.of(payment));

        assertThrows(
                IdempotencyConflictException.class,
                () -> service.createPayment(request, idempotencyKey)
        );
    }

    @Test
    void shouldRejectBlankIdempotencyKey() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.createPayment(request, " ")
        );

        verifyNoInteractions(paymentRepository);
    }

    @Test
    void shouldRejectNullIdempotencyKey() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.createPayment(request, null)
        );

        verifyNoInteractions(paymentRepository);
    }

    @Test
    void shouldRejectIdempotencyKeyLongerThan100Characters() {
        String longKey = "A".repeat(101);

        assertThrows(
                IllegalArgumentException.class,
                () -> service.createPayment(request, longKey)
        );

        verifyNoInteractions(paymentRepository);
    }

    @Test
    void shouldConfirmOfflinePaymentSuccessfully() {
        Payment payment = createOfflinePayment();

        when(paymentRepository.findByPaymentRefForUpdate("PAY-OFFLINE-001"))
                .thenReturn(Optional.of(payment));

        when(paymentRepository.save(any(Payment.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        Payment result = service.confirmOfflinePayment(
                "PAY-OFFLINE-001",
                AGENT_ID
        );

        assertEquals(PaymentStatus.CONFIRME, result.getStatus());
        assertEquals(AGENT_ID, result.getConfirmedBy());

        verify(paymentRepository).findByPaymentRefForUpdate(
                "PAY-OFFLINE-001"
        );
        verify(paymentRepository).save(payment);
    }

    @Test
    void shouldRejectOfflineConfirmationForMobileMoneyPayment() {
        Payment payment = createPayment();

        when(paymentRepository.findByPaymentRefForUpdate("PAY-123456789"))
                .thenReturn(Optional.of(payment));

        assertThrows(
                InvalidPaymentOperationException.class,
                () -> service.confirmOfflinePayment(
                        "PAY-123456789",
                        AGENT_ID
                )
        );

        verify(paymentRepository, never()).save(any(Payment.class));
    }

    @Test
    void shouldRejectOfflineConfirmationForAlreadyProcessedPayment() {
        Payment payment = createOfflinePayment();
        payment.setStatus(PaymentStatus.CONFIRME);

        when(paymentRepository.findByPaymentRefForUpdate("PAY-OFFLINE-001"))
                .thenReturn(Optional.of(payment));

        assertThrows(
                InvalidPaymentOperationException.class,
                () -> service.confirmOfflinePayment(
                        "PAY-OFFLINE-001",
                        AGENT_ID
                )
        );

        verify(paymentRepository, never()).save(any(Payment.class));
    }

    private Payment createPayment() {
        Payment payment = new Payment();

        payment.setPaymentRef("PAY-123456789");
        payment.setEnrollmentId(ENROLLMENT_ID);
        payment.setStudentUserId(STUDENT_ID);
        payment.setIdempotencyKey(idempotencyKey);
        payment.setAmount(new BigDecimal("15000.00"));
        payment.setChannel(PaymentChannel.MOBILE_MONEY);

        return payment;
    }

    private Payment createOfflinePayment() {
        Payment payment = new Payment();

        payment.setPaymentRef("PAY-OFFLINE-001");
        payment.setEnrollmentId(ENROLLMENT_ID);
        payment.setStudentUserId(STUDENT_ID);
        payment.setIdempotencyKey("IDEMPOTENCY-OFFLINE-001");
        payment.setAmount(new BigDecimal("15000.00"));
        payment.setChannel(PaymentChannel.HORS_LIGNE);
        payment.setStatus(PaymentStatus.EN_ATTENTE);

        return payment;
    }
}
