
package cm.univ.paiements.repository;

import cm.univ.paiements.entity.Payment;

import jakarta.persistence.LockModeType;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findByPaymentRef(String paymentRef);

    Optional<Payment> findByStudentUserIdAndIdempotencyKey(
            UUID studentUserId,
            String idempotencyKey
    );

    Optional<Payment> findByEnrollmentId(UUID enrollmentId);

    Page<Payment> findByStudentUserIdOrderByCreatedAtDesc(
            UUID studentUserId,
            Pageable pageable
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p WHERE p.paymentRef = :paymentRef")
    Optional<Payment> findByPaymentRefForUpdate(
            @Param("paymentRef") String paymentRef
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p WHERE p.id = :id")
    Optional<Payment> findByIdForUpdate(
            @Param("id") Long id
    );

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p WHERE p.enrollmentId = :enrollmentId")
    Optional<Payment> findByEnrollmentIdForUpdate(
            @Param("enrollmentId") UUID enrollmentId
    );

    @Modifying
    @Query(value = """
        INSERT INTO schema_payments.payments (
            payment_ref,
            enrollment_id,
            student_user_id,
            idempotency_key,
            amount,
            channel
        )
        VALUES (
            :paymentRef,
            :enrollmentId,
            :studentUserId,
            :idempotencyKey,
            :amount,
            :channel
        )
        ON CONFLICT DO NOTHING
        """, nativeQuery = true)
    int insertIfIdempotencyKeyNotExists(
            @Param("paymentRef") String paymentRef,
            @Param("enrollmentId") UUID enrollmentId,
            @Param("studentUserId") UUID studentUserId,
            @Param("idempotencyKey") String idempotencyKey,
            @Param("amount") BigDecimal amount,
            @Param("channel") String channel
    );
}
