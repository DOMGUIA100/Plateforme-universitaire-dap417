
package cm.univ.paiements.service;

import cm.univ.paiements.dto.CreatePaymentRequest;
import cm.univ.paiements.dto.PaymentCreationResult;
import cm.univ.paiements.entity.Payment;
import cm.univ.paiements.entity.PaymentChannel;
import cm.univ.paiements.entity.PaymentStatus;
import cm.univ.paiements.exception.IdempotencyConflictException;
import cm.univ.paiements.exception.InvalidPaymentOperationException;
import cm.univ.paiements.exception.PaymentNotFoundException;
import cm.univ.paiements.repository.PaymentRepository;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentServiceTest {

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private ApplicationEventPublisher eventPublisher;

    private PaymentService service;
    private CreatePaymentRequest request;

    private static final UUID ENROLLMENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000010");

    private static final UUID STUDENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000020");

    private static final UUID OTHER_STUDENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000030");

    private static final UUID AGENT_ID =
            UUID.fromString("00000000-0000-0000-0000-000000000050");

    private final String idempotencyKey = "IDEMPOTENCY-TEST-001";

    @BeforeEach
    void setUp() {
        service = new PaymentService(paymentRepository, eventPublisher);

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

        when(paymentRepository.findByStudentUserIdAndIdempotencyKey(
                STUDENT_ID, idempotencyKey
        )).thenReturn(Optional.of(payment));

        PaymentCreationResult result =
                service.createPayment(request, idempotencyKey);

        assertTrue(result.created());
        assertEquals(payment, result.payment());

        verify(paymentRepository).findByStudentUserIdAndIdempotencyKey(
                STUDENT_ID, idempotencyKey
        );

        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldReturnExistingPaymentForRepeatedRequest() {
        Payment payment = createPayment();

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), eq(ENROLLMENT_ID), eq(STUDENT_ID),
                eq(idempotencyKey), any(BigDecimal.class), anyString()
        )).thenReturn(0);

        when(paymentRepository.findByStudentUserIdAndIdempotencyKey(
                STUDENT_ID, idempotencyKey
        )).thenReturn(Optional.of(payment));

        PaymentCreationResult result =
                service.createPayment(request, idempotencyKey);

        assertFalse(result.created());
        assertEquals(payment, result.payment());

        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldAllowDifferentStudentsToUseSameIdempotencyKey() {
        UUID otherEnrollmentId =
                UUID.fromString("00000000-0000-0000-0000-000000000098");

        Payment otherPayment = createPayment();
        otherPayment.setStudentUserId(OTHER_STUDENT_ID);
        otherPayment.setEnrollmentId(otherEnrollmentId);
        otherPayment.setPaymentRef("PAY-OTHER-STUDENT");

        request.setStudentUserId(OTHER_STUDENT_ID);
        request.setEnrollmentId(otherEnrollmentId);

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), eq(otherEnrollmentId), eq(OTHER_STUDENT_ID),
                eq(idempotencyKey), any(BigDecimal.class), anyString()
        )).thenReturn(1);

        when(paymentRepository.findByStudentUserIdAndIdempotencyKey(
                OTHER_STUDENT_ID, idempotencyKey
        )).thenReturn(Optional.of(otherPayment));

        PaymentCreationResult result =
                service.createPayment(request, idempotencyKey);

        assertTrue(result.created());
        assertEquals(OTHER_STUDENT_ID, result.payment().getStudentUserId());
        assertEquals(otherEnrollmentId, result.payment().getEnrollmentId());

        verify(paymentRepository).findByStudentUserIdAndIdempotencyKey(
                OTHER_STUDENT_ID, idempotencyKey
        );
    }

    @Test
    void shouldRejectSecondPaymentForSameEnrollmentWithDifferentKey() {
        String secondKey = "IDEMPOTENCY-TEST-002";
        Payment existingPayment = createPayment();

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), eq(ENROLLMENT_ID), eq(STUDENT_ID),
                eq(secondKey), any(BigDecimal.class), anyString()
        )).thenReturn(0);

        when(paymentRepository.findByStudentUserIdAndIdempotencyKey(
                STUDENT_ID, secondKey
        )).thenReturn(Optional.empty());

        when(paymentRepository.findByEnrollmentId(ENROLLMENT_ID))
                .thenReturn(Optional.of(existingPayment));

        assertThrows(
                InvalidPaymentOperationException.class,
                () -> service.createPayment(request, secondKey)
        );

        verify(paymentRepository).findByEnrollmentId(ENROLLMENT_ID);
        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldRejectSameKeyWithDifferentAmount() {
        Payment payment = createPayment();
        request.setAmount(new BigDecimal("20000.00"));

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), eq(ENROLLMENT_ID), eq(STUDENT_ID),
                eq(idempotencyKey), any(BigDecimal.class), anyString()
        )).thenReturn(0);

        when(paymentRepository.findByStudentUserIdAndIdempotencyKey(
                STUDENT_ID, idempotencyKey
        )).thenReturn(Optional.of(payment));

        assertThrows(
                IdempotencyConflictException.class,
                () -> service.createPayment(request, idempotencyKey)
        );
    }

    @Test
    void shouldRejectSameKeyWithDifferentEnrollment() {
        Payment payment = createPayment();

        request.setEnrollmentId(
                UUID.fromString("00000000-0000-0000-0000-000000000099")
        );

        when(paymentRepository.insertIfIdempotencyKeyNotExists(
                anyString(), any(UUID.class), eq(STUDENT_ID),
                eq(idempotencyKey), any(BigDecimal.class), anyString()
        )).thenReturn(0);

        when(paymentRepository.findByStudentUserIdAndIdempotencyKey(
                STUDENT_ID, idempotencyKey
        )).thenReturn(Optional.of(payment));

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
    void shouldRejectNullPaymentRequest() {
        assertThrows(
                IllegalArgumentException.class,
                () -> service.createPayment(null, idempotencyKey)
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
                "PAY-OFFLINE-001", AGENT_ID
        );

        assertEquals(PaymentStatus.CONFIRME, result.getStatus());
        assertEquals(AGENT_ID, result.getConfirmedBy());

        verify(paymentRepository).findByPaymentRefForUpdate(
                "PAY-OFFLINE-001"
        );
        verify(paymentRepository).save(payment);

        verify(eventPublisher).publishEvent(
                any(PaymentNotificationEvent.class)
        );
    }

    @Test
    void shouldConfirmOfflinePaymentByIdSuccessfully() {
        Payment payment = createOfflinePayment();
        payment.setId(1L);

        when(paymentRepository.findByIdForUpdate(1L))
                .thenReturn(Optional.of(payment));

        when(paymentRepository.save(any(Payment.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        Payment result = service.confirmOfflinePaymentById(1L, AGENT_ID);

        assertEquals(PaymentStatus.CONFIRME, result.getStatus());
        assertEquals(AGENT_ID, result.getConfirmedBy());

        verify(paymentRepository).findByIdForUpdate(1L);
        verify(paymentRepository, never()).findByPaymentRefForUpdate(anyString());
        verify(paymentRepository).save(payment);

        verify(eventPublisher).publishEvent(
                any(PaymentNotificationEvent.class)
        );
    }

    @Test
    void shouldRejectOfflineConfirmationForMobileMoneyPayment() {
        Payment payment = createPayment();

        when(paymentRepository.findByPaymentRefForUpdate("PAY-123456789"))
                .thenReturn(Optional.of(payment));

        assertThrows(
                InvalidPaymentOperationException.class,
                () -> service.confirmOfflinePayment("PAY-123456789", AGENT_ID)
        );

        verify(paymentRepository, never()).save(any(Payment.class));
        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldRejectOfflineConfirmationForAlreadyProcessedPayment() {
        Payment payment = createOfflinePayment();
        payment.setStatus(PaymentStatus.CONFIRME);

        when(paymentRepository.findByPaymentRefForUpdate("PAY-OFFLINE-001"))
                .thenReturn(Optional.of(payment));

        assertThrows(
                InvalidPaymentOperationException.class,
                () -> service.confirmOfflinePayment("PAY-OFFLINE-001", AGENT_ID)
        );

        verify(paymentRepository, never()).save(any(Payment.class));
        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldFlagConfirmedPaymentForRejectedEnrollment() {
        Payment payment = createPayment();
        payment.setStatus(PaymentStatus.CONFIRME);

        when(paymentRepository.findByEnrollmentIdForUpdate(ENROLLMENT_ID))
                .thenReturn(Optional.of(payment));

        when(paymentRepository.save(any(Payment.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        Payment result = service.flagRejectedEnrollment(ENROLLMENT_ID);

        assertTrue(result.isFinancialAlert());
        assertEquals(PaymentStatus.CONFIRME, result.getStatus());

        verify(paymentRepository).findByEnrollmentIdForUpdate(ENROLLMENT_ID);
        verify(paymentRepository).save(payment);
        verify(eventPublisher).publishEvent(any(PaymentNotificationEvent.class));
    }

    @Test
    void shouldNotPublishDuplicateFinancialAlert() {
        Payment payment = createPayment();
        payment.setStatus(PaymentStatus.CONFIRME);
        payment.setFinancialAlert(true);

        when(paymentRepository.findByEnrollmentIdForUpdate(ENROLLMENT_ID))
                .thenReturn(Optional.of(payment));

        when(paymentRepository.save(any(Payment.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));

        service.flagRejectedEnrollment(ENROLLMENT_ID);

        verify(paymentRepository).save(payment);
        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldRejectFinancialAlertForUnconfirmedPayment() {
        Payment payment = createPayment();

        when(paymentRepository.findByEnrollmentIdForUpdate(ENROLLMENT_ID))
                .thenReturn(Optional.of(payment));

        assertThrows(
                InvalidPaymentOperationException.class,
                () -> service.flagRejectedEnrollment(ENROLLMENT_ID)
        );

        verify(paymentRepository, never()).save(any(Payment.class));
        verifyNoInteractions(eventPublisher);
    }

    @Test
    void shouldRejectFinancialAlertWhenPaymentDoesNotExist() {
        when(paymentRepository.findByEnrollmentIdForUpdate(ENROLLMENT_ID))
                .thenReturn(Optional.empty());

        assertThrows(
                PaymentNotFoundException.class,
                () -> service.flagRejectedEnrollment(ENROLLMENT_ID)
        );

        verify(paymentRepository, never()).save(any(Payment.class));
        verifyNoInteractions(eventPublisher);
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

    @Test
    void shouldReturnMyPaymentsPage() {
        Pageable pageable = PageRequest.of(0, 20);
        Page<Payment> expectedPage =
                new PageImpl<>(List.of(createPayment()), pageable, 1);

        when(paymentRepository.findByStudentUserIdOrderByCreatedAtDesc(
                STUDENT_ID, pageable
        )).thenReturn(expectedPage);

        Page<Payment> result = service.findMyPayments(STUDENT_ID, pageable);

        assertEquals(1, result.getTotalElements());
        assertEquals(1, result.getContent().size());
        assertEquals(expectedPage, result);

        verify(paymentRepository).findByStudentUserIdOrderByCreatedAtDesc(
                STUDENT_ID, pageable
        );
    }

    @Test
    void shouldReturnEmptyMyPaymentsPage() {
        Pageable pageable = PageRequest.of(0, 20);
        Page<Payment> emptyPage = Page.empty(pageable);

        when(paymentRepository.findByStudentUserIdOrderByCreatedAtDesc(
                STUDENT_ID, pageable
        )).thenReturn(emptyPage);

        Page<Payment> result = service.findMyPayments(STUDENT_ID, pageable);

        assertTrue(result.isEmpty());
        assertEquals(0, result.getTotalElements());
    }
}
