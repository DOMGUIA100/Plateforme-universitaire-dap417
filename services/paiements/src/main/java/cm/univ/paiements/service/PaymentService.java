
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

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
@Transactional
public class PaymentService {

    private final PaymentRepository paymentRepository;

    public PaymentService(PaymentRepository paymentRepository) {
        this.paymentRepository = paymentRepository;
    }

    /**
     * Cree un paiement en garantissant l'idempotence.
     */
    public PaymentCreationResult createPayment(
            CreatePaymentRequest request,
            String idempotencyKey) {

        if (idempotencyKey == null || idempotencyKey.isBlank()) {
            throw new IllegalArgumentException(
                    "La cle d'idempotence est obligatoire."
            );
        }

        if (idempotencyKey.length() > 100) {
            throw new IllegalArgumentException(
                    "La cle d'idempotence ne doit pas depasser 100 caracteres."
            );
        }

        int inserted = paymentRepository.insertIfIdempotencyKeyNotExists(
                generatePaymentReference(),
                request.getEnrollmentId(),
                request.getStudentUserId(),
                idempotencyKey,
                request.getAmount(),
                request.getChannel().name()
        );

        Payment payment = paymentRepository
                .findByIdempotencyKey(idempotencyKey)
                .orElseThrow(() -> new IllegalStateException(
                        "Impossible de retrouver le paiement apres l'insertion."
                ));

        if (!payment.getEnrollmentId().equals(request.getEnrollmentId())
                || !payment.getStudentUserId().equals(request.getStudentUserId())
                || payment.getAmount().compareTo(request.getAmount()) != 0
                || payment.getChannel() != request.getChannel()) {

            throw new IdempotencyConflictException(
                    "Cette cle d'idempotence est deja utilisee pour une autre demande."
            );
        }

        return new PaymentCreationResult(payment, inserted == 1);
    }

    /**
     * Confirme un paiement effectue hors ligne.
     *
     * L'identifiant de l'agent doit provenir d'une source
     * authentifiee et autorisee au niveau du controleur.
     */
    public Payment confirmOfflinePayment(
            String paymentRef,
            Long agentId) {

        if (agentId == null || agentId <= 0) {
            throw new IllegalArgumentException(
                    "L'identifiant de l'agent est invalide."
            );
        }

        Payment payment = paymentRepository
                .findByPaymentRefForUpdate(paymentRef)
                .orElseThrow(() -> new PaymentNotFoundException(
                        "Paiement introuvable : " + paymentRef
                ));

        if (payment.getChannel() != PaymentChannel.HORS_LIGNE) {
            throw new InvalidPaymentOperationException(
                    "Seuls les paiements hors ligne peuvent etre confirmes par un agent."
            );
        }

        if (payment.getStatus() != PaymentStatus.EN_ATTENTE) {
            throw new InvalidPaymentOperationException(
                    "Ce paiement a deja ete traite et ne peut plus etre confirme."
            );
        }

        payment.setStatus(PaymentStatus.CONFIRME);
        payment.setConfirmedBy(agentId);

        return paymentRepository.save(payment);
    }

    private String generatePaymentReference() {
        return "PAY-" + UUID.randomUUID()
                .toString()
                .replace("-", "")
                .substring(0, 20)
                .toUpperCase();
    }

    @Transactional(readOnly = true)
    public Optional<Payment> findByPaymentRef(String paymentRef) {
        return paymentRepository.findByPaymentRef(paymentRef);
    }

    @Transactional(readOnly = true)
    public Optional<Payment> findByIdempotencyKey(String idempotencyKey) {
        return paymentRepository.findByIdempotencyKey(idempotencyKey);
    }

    @Transactional(readOnly = true)
    public List<Payment> findMyPayments(Long studentUserId) {
        return paymentRepository
                .findByStudentUserIdOrderByCreatedAtDesc(studentUserId);
    }

    @Transactional(readOnly = true)
    public Optional<Payment> findByEnrollmentId(Long enrollmentId) {
        return paymentRepository.findByEnrollmentId(enrollmentId);
    }
}
