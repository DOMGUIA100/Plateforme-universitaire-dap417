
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

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private PaymentRepository paymentRepository;

    private PaymentService service;

    private CreatePaymentRequest request;

    private final String idempotencyKey = "IDEMPOTENCY-TEST-001";

    @BeforeEach
    void setUp() {
        service = new PaymentService(paymentRepository);

        request = new CreatePaymentRequest();
        request.setEnrollmentId(10L);
        request.setStudentUserId(20L);
        request.setAmount(new BigDecimal("15000.00"));
        request.setChannel(PaymentChannel.MOBILE_MONEY);
    }

    @Test
    void shouldCreatePaymentSuccessfully() {
        Payment payment = createPayment();

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), eq(10L), eq(20L),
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
                anyString(), eq(10L), eq(20L),
                eq(idempotencyKey), eq(new BigDecimal("15000.00")),
                eq("MOBILE_MONEY")
        );
    }

    @Test
    void shouldReturnExistingPaymentForRepeatedRequest() {
        Payment payment = createPayment();

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), anyLong(), anyLong(),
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
                anyString(), anyLong(), anyLong(),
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
                50L
        );

        assertEquals(PaymentStatus.CONFIRME, result.getStatus());
        assertEquals(50L, result.getConfirmedBy());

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
                        50L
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
                        50L
                )
        );

        verify(paymentRepository, never()).save(any(Payment.class));
    }

    private Payment createPayment() {
        Payment payment = new Payment();

        payment.setPaymentRef("PAY-123456789");
        payment.setEnrollmentId(10L);
        payment.setStudentUserId(20L);
        payment.setIdempotencyKey(idempotencyKey);
        payment.setAmount(new BigDecimal("15000.00"));
        payment.setChannel(PaymentChannel.MOBILE_MONEY);

        return payment;
    }

    private Payment createOfflinePayment() {
        Payment payment = new Payment();

        payment.setPaymentRef("PAY-OFFLINE-001");
        payment.setEnrollmentId(10L);
        payment.setStudentUserId(20L);
        payment.setIdempotencyKey("IDEMPOTENCY-OFFLINE-001");
        payment.setAmount(new BigDecimal("15000.00"));
        payment.setChannel(PaymentChannel.HORS_LIGNE);
        payment.setStatus(PaymentStatus.EN_ATTENTE);

        return payment;
    }
}
