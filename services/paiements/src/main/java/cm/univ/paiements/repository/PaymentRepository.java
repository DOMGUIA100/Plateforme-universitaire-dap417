package cm.univ.paiements.repository;

import cm.univ.paiements.domain.Payment;
import cm.univ.paiements.domain.PaymentStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.jpa.repository.QueryHints;
import jakarta.persistence.QueryHint;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface PaymentRepository extends JpaRepository<Payment, UUID> {
    Optional<Payment> findByStudentUserIdAndIdempotencyKey(UUID studentUserId, String idempotencyKey);

    Page<Payment> findByStudentUserId(UUID studentUserId, Pageable pageable);

    Page<Payment> findByStatus(PaymentStatus status, Pageable pageable);

    /** Paiements d'une inscription, le plus récent d'abord. */
    List<Payment> findByEnrollmentIdOrderByCreatedAtDesc(UUID enrollmentId);

    boolean existsByEnrollmentIdAndStatus(UUID enrollmentId, PaymentStatus status);

    /** Verrou pendant le traitement d'un rappel : deux rappels du même paiement passent l'un après l'autre. */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select p from Payment p where p.paymentRef = :ref")
    Optional<Payment> findByPaymentRefForUpdate(@Param("ref") String paymentRef);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @QueryHints(@QueryHint(name = "jakarta.persistence.lock.timeout", value = "3000"))
    @Query("select p from Payment p where p.id = :id")
    Optional<Payment> findByIdForUpdate(@Param("id") UUID id);

    @Query(value = "select nextval('schema_payments.payment_ref_seq')", nativeQuery = true)
    long nextReferenceNumber();
}
