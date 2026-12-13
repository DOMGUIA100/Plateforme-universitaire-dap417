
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

import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Optional;
import java.util.UUID;

@Service
@Transactional
public class PaymentService {

    private final PaymentRepository paymentRepository;
    private final ApplicationEventPublisher eventPublisher;

    public PaymentService(
            PaymentRepository paymentRepository,
            ApplicationEventPublisher eventPublisher) {
        this.paymentRepository = paymentRepository;
        this.eventPublisher = eventPublisher;
    }

    /**
     * Cree un paiement en garantissant l'idempotence par etudiant
     * et un seul paiement par inscription.
     */
    public PaymentCreationResult createPayment(
            CreatePaymentRequest request,
            String idempotencyKey) {

        if (request == null
                || request.getEnrollmentId() == null
                || request.getStudentUserId() == null
                || request.getAmount() == null
                || request.getChannel() == null) {
            throw new IllegalArgumentException(
                    "Les informations du paiement sont obligatoires."
            );
        }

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

        Optional<Payment> paymentByKey =
                paymentRepository.findByStudentUserIdAndIdempotencyKey(
                        request.getStudentUserId(),
                        idempotencyKey
                );

        if (paymentByKey.isPresent()) {
            Payment payment = paymentByKey.get();

            if (!payment.getEnrollmentId().equals(request.getEnrollmentId())
                    || payment.getAmount().compareTo(request.getAmount()) != 0
                    || payment.getChannel() != request.getChannel()) {

                throw new IdempotencyConflictException(
                        "Cette cle d'idempotence est deja utilisee pour une autre demande."
                );
            }

            return new PaymentCreationResult(payment, inserted == 1);
        }

        if (paymentRepository.findByEnrollmentId(
                request.getEnrollmentId()).isPresent()) {
            throw new InvalidPaymentOperationException(
                    "Un paiement existe deja pour cette inscription."
            );
        }

        throw new IllegalStateException(
                "Impossible de retrouver le paiement apres l'insertion."
        );
    }

    /**
     * Confirme un paiement effectue hors ligne.
     */
    public Payment confirmOfflinePayment(
            String paymentRef,
            UUID agentId) {

        if (agentId == null) {
            throw new IllegalArgumentException(
                    "L'identifiant de l'agent est invalide."
            );
        }

        Payment payment = paymentRepository
                .findByPaymentRefForUpdate(paymentRef)
                .orElseThrow(() -> new PaymentNotFoundException(
                        "Paiement introuvable : " + paymentRef
                ));

        return confirmLockedPayment(payment, agentId);
    }

    /**
     * Confirme un paiement deja verrouille.
     */
    private Payment confirmLockedPayment(Payment payment, UUID agentId) {

        if (agentId == null) {
            throw new IllegalArgumentException(
                    "L'identifiant de l'agent est invalide."
            );
        }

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

        Payment savedPayment = paymentRepository.save(payment);

        eventPublisher.publishEvent(
                new PaymentNotificationEvent(
                        savedPayment.getStudentUserId(),
                        "PAYMENT_CONFIRMED",
                        "Paiement confirme",
                        "Votre paiement " + savedPayment.getPaymentRef()
                                + " d'un montant de "
                                + savedPayment.getAmount()
                                + " FCFA a ete confirme.",
                        null
                )
        );

        return savedPayment;
    }

    /**
     * Confirme un paiement hors ligne a partir de son identifiant technique.
     */
    public Payment confirmOfflinePaymentById(Long paymentId, UUID agentId) {

        if (paymentId == null) {
            throw new IllegalArgumentException(
                    "L'identifiant du paiement est obligatoire."
            );
        }

        if (agentId == null) {
            throw new IllegalArgumentException(
                    "L'identifiant de l'agent est invalide."
            );
        }

        Payment payment = paymentRepository
                .findByIdForUpdate(paymentId)
                .orElseThrow(() -> new PaymentNotFoundException(
                        "Paiement introuvable : " + paymentId
                ));

        return confirmLockedPayment(payment, agentId);
    }

    /**
     * Signale un paiement confirme associe a une inscription rejetee.
     */
    public Payment flagRejectedEnrollment(UUID enrollmentId) {

        if (enrollmentId == null) {
            throw new IllegalArgumentException(
                    "L'identifiant de l'inscription est obligatoire."
            );
        }

        Payment payment = paymentRepository
                .findByEnrollmentIdForUpdate(enrollmentId)
                .orElseThrow(() -> new PaymentNotFoundException(
                        "Aucun paiement trouve pour cette inscription."
                ));

        if (payment.getStatus() != PaymentStatus.CONFIRME) {
            throw new InvalidPaymentOperationException(
                    "Seul un paiement confirme peut declencher une alerte financiere."
            );
        }

        boolean newFinancialAlert = !payment.isFinancialAlert();

        payment.setFinancialAlert(true);

        Payment savedPayment = paymentRepository.save(payment);

        if (newFinancialAlert) {
            eventPublisher.publishEvent(
                    new PaymentNotificationEvent(
                            savedPayment.getStudentUserId(),
                            "FINANCIAL_ALERT",
                            "Alerte financiere",
                            "Une alerte financiere concerne votre paiement "
                                    + savedPayment.getPaymentRef()
                                    + " associe a une inscription rejetee.",
                            null
                    )
            );
        }

        return savedPayment;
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
    public Optional<Payment> findByIdempotencyKey(
            UUID studentUserId,
            String idempotencyKey) {

        return paymentRepository.findByStudentUserIdAndIdempotencyKey(
                studentUserId,
                idempotencyKey
        );
    }

    @Transactional(readOnly = true)
    public Page<Payment> findMyPayments(
            UUID studentUserId,
            Pageable pageable) {

        return paymentRepository
                .findByStudentUserIdOrderByCreatedAtDesc(
                        studentUserId,
                        pageable
                );
    }

    @Transactional(readOnly = true)
    public Optional<Payment> findByEnrollmentId(UUID enrollmentId) {
        return paymentRepository.findByEnrollmentId(enrollmentId);
    }
}
