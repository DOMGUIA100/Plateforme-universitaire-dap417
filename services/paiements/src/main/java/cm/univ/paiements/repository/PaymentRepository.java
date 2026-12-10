
package cm.univ.paiements.repository;

import cm.univ.paiements.entity.Payment;

import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;

public interface PaymentRepository extends JpaRepository<Payment, Long> {

    Optional<Payment> findByPaymentRef(String paymentRef);

    /**
     * Recherche un paiement en verrouillant sa ligne en base.
     * Évite les modifications concurrentes lors des callbacks.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM Payment p WHERE p.paymentRef = :paymentRef")
    Optional<Payment> findByPaymentRefForUpdate(
            @Param("paymentRef") String paymentRef
    );

    Optional<Payment> findByIdempotencyKey(String idempotencyKey);

    List<Payment> findByStudentUserIdOrderByCreatedAtDesc(Long studentUserId);

    Optional<Payment> findByEnrollmentId(Long enrollmentId);

    /**
     * Insère un paiement uniquement si sa clé d'idempotence
     * n'existe pas déjà.
     */
    @Modifying(
        flushAutomatically = true,
        clearAutomatically = true
    )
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
        ON CONFLICT (idempotency_key) DO NOTHING
        """, nativeQuery = true)
    int insertIfIdempotencyKeyNotExists(
            @Param("paymentRef") String paymentRef,
            @Param("enrollmentId") Long enrollmentId,
            @Param("studentUserId") Long studentUserId,
            @Param("idempotencyKey") String idempotencyKey,
            @Param("amount") BigDecimal amount,
            @Param("channel") String channel
    );
}
