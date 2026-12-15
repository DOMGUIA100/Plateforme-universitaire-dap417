package cm.univ.paiements.service;

import cm.univ.paiements.common.ApiException;
import cm.univ.paiements.common.AppPrincipal;
import cm.univ.paiements.domain.FinancialAlert;
import cm.univ.paiements.domain.Payment;
import cm.univ.paiements.domain.PaymentStatus;
import cm.univ.paiements.dto.EnrollmentPaymentContext;
import cm.univ.paiements.dto.FinancialAlertResponse;
import cm.univ.paiements.dto.OfflineConfirmationRequest;
import cm.univ.paiements.dto.PaymentCreateRequest;
import cm.univ.paiements.dto.PaymentResponse;
import cm.univ.paiements.dto.PaymentStatusSummary;
import cm.univ.paiements.repository.FinancialAlertRepository;
import cm.univ.paiements.repository.PaymentRepository;
import org.slf4j.MDC;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Year;
import java.time.ZoneId;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.UUID;

/**
 * Paiement des frais (BF8) et suivi par l'agent financier (BF9).
 * <ul>
 *   <li>N8 : même {@code Idempotency-Key} pour le même étudiant → le paiement déjà créé, jamais de doublon ;</li>
 *   <li>au plus un paiement en cours ou confirmé par inscription ; un paiement refusé peut être retenté ;</li>
 *   <li>RG7 : l'étudiant est notifié de la confirmation (rappel de l'opérateur ou caisse) et du refus.</li>
 * </ul>
 */
@Service
public class PaymentService {
    static final int MAX_PAGE_SIZE = 100;
    private static final String STUDENT = "ROLE_STUDENT";
    private static final String[] FINANCE = {"ROLE_FINANCE_AGENT", "ROLE_ADMIN"};

    private final PaymentRepository payments;
    private final FinancialAlertRepository alerts;
    private final OperatorSimulator operator;
    private final ApplicationEventPublisher events;
    private final EnrollmentClient enrollments;
    private final boolean testAmounts;

    public PaymentService(PaymentRepository payments, FinancialAlertRepository alerts, OperatorSimulator operator,
                          ApplicationEventPublisher events, EnrollmentClient enrollments,
                          @Value("${payment.operator.test-amounts:true}") boolean testAmounts) {
        this.payments = payments;
        this.alerts = alerts;
        this.operator = operator;
        this.events = events;
        this.enrollments = enrollments;
        this.testAmounts = testAmounts;
    }

    /** Paiement créé ({@code replay} faux, 201) ou rejeu de la même clé ({@code replay} vrai, 200). */
    public record Created(PaymentResponse payment, boolean replay) { }

    @Transactional
    public Created create(PaymentCreateRequest request, String idempotencyKey, AppPrincipal principal) {
        if (principal == null || !principal.hasRole(STUDENT)) {
            throw ApiException.forbidden("Le paiement des frais est réservé à l'étudiant connecté.");
        }
        String key = checkedKey(idempotencyKey);
        Optional<Payment> existing = payments.findByStudentUserIdAndIdempotencyKey(principal.userId(), key);
        if (existing.isPresent()) return new Created(PaymentResponse.from(existing.get()), true);

        if (payments.existsByEnrollmentIdAndStatus(request.enrollmentId(), PaymentStatus.CONFIRME)) {
            throw ApiException.conflict("ALREADY_PAID", "Les frais de cette inscription sont déjà payés.");
        }
        if (payments.existsByEnrollmentIdAndStatus(request.enrollmentId(), PaymentStatus.EN_ATTENTE)) {
            throw ApiException.conflict("PAYMENT_IN_PROGRESS",
                    "Un paiement est déjà en cours pour cette inscription : attendez sa confirmation.");
        }
        checkEnrollment(request, principal);
        if (request.channel().isOnline() && operator.isDown(request.amount())) {
            throw new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "PAYMENT_PROVIDER_UNAVAILABLE",
                    "Le service de paiement est momentanément indisponible. Aucun montant n'a été débité, réessayez plus tard.");
        }
        Payment payment = new Payment(nextReference(), request.enrollmentId(), principal.userId(), principal.email(),
                key, request.amount(), request.channel());
        payments.saveAndFlush(payment);
        if (request.channel().isOnline()) {
            events.publishEvent(new PaymentSubmitted(payment.getPaymentRef(), payment.getAmount()));
        }
        return new Created(PaymentResponse.from(payment), false);
    }

    /**
     * La demande appartient à l'étudiant, est encore ouverte, et le montant est celui des frais de sa formation.
     * Les montants de test de l'opérateur simulé (50000 à 50004) restent permis hors production.
     */
    private void checkEnrollment(PaymentCreateRequest request, AppPrincipal principal) {
        EnrollmentPaymentContext context = enrollments.paymentContext(request.enrollmentId());
        if (!principal.userId().equals(context.studentUserId())) {
            throw ApiException.forbidden("Cette demande d'inscription n'est pas la vôtre : vous ne pouvez payer que vos propres frais.");
        }
        if (context.isClosed()) {
            throw ApiException.conflict("ENROLLMENT_CLOSED", "VALIDE".equals(context.status())
                    ? "Cette inscription est déjà validée : aucun paiement supplémentaire n'est attendu."
                    : "Cette demande a été rejetée : aucun paiement n'est attendu. Consultez le motif dans votre dossier.");
        }
        boolean testAmount = testAmounts && request.amount() >= OperatorSimulator.SUCCESS
                && request.amount() <= OperatorSimulator.DUPLICATE;
        if (request.amount() != context.tuitionFee() && !testAmount) {
            throw ApiException.unprocessable("AMOUNT_MISMATCH", "Le montant doit être exactement celui des frais de "
                    + context.formationTitle() + " : " + formatAmount(context.tuitionFee()) + ".");
        }
    }

    /** Après une collision d'insertion (deux envois simultanés de la même clé) : le paiement gagnant. */
    @Transactional(readOnly = true)
    public Optional<PaymentResponse> replay(String idempotencyKey, AppPrincipal principal) {
        return payments.findByStudentUserIdAndIdempotencyKey(principal.userId(), checkedKey(idempotencyKey))
                .map(PaymentResponse::from);
    }

    @Transactional(readOnly = true)
    public Page<PaymentResponse> mine(int page, int size, AppPrincipal principal) {
        return payments.findByStudentUserId(principal.userId(), newestFirst(page, size)).map(PaymentResponse::from);
    }

    @Transactional(readOnly = true)
    public Page<PaymentResponse> list(PaymentStatus status, int page, int size, AppPrincipal principal) {
        requireFinance(principal);
        Pageable pageable = newestFirst(page, size);
        Page<Payment> result = status == null ? payments.findAll(pageable) : payments.findByStatus(status, pageable);
        return result.map(PaymentResponse::from);
    }

    @Transactional(readOnly = true)
    public PaymentResponse get(UUID id, AppPrincipal principal) {
        Payment payment = payments.findById(id).orElseThrow(() -> ApiException.notFound("Paiement introuvable."));
        if (!payment.getStudentUserId().equals(principal.userId()) && !principal.hasAnyRole(FINANCE)) {
            throw ApiException.forbidden("Ce paiement ne vous appartient pas.");
        }
        return PaymentResponse.from(payment);
    }

    /** BF9 : paiement réglé à la caisse ou par virement, confirmé par l'agent financier (tracé, RG5). */
    @Transactional
    public PaymentResponse confirmOffline(UUID id, OfflineConfirmationRequest request, AppPrincipal principal) {
        requireFinance(principal);
        Payment payment = payments.findByIdForUpdate(id).orElseThrow(() -> ApiException.notFound("Paiement introuvable."));
        if (payment.getStatus() == PaymentStatus.CONFIRME) {
            throw ApiException.conflict("ALREADY_PAID", "Ce paiement est déjà confirmé.");
        }
        if (payment.getStatus() != PaymentStatus.EN_ATTENTE) {
            throw ApiException.conflict("INVALID_STATE",
                    "Seul un paiement en attente peut être confirmé ; celui-ci est " + payment.getStatus() + ".");
        }
        String comment = request == null || request.comment() == null || request.comment().isBlank()
                ? null : request.comment().strip();
        payment.confirmOffline(principal.userId(), comment);
        payments.save(payment);
        notifyStudent(payment);
        return PaymentResponse.from(payment);
    }

    @Transactional(readOnly = true)
    public Page<FinancialAlertResponse> alerts(boolean resolved, int page, int size, AppPrincipal principal) {
        requireFinance(principal);
        return alerts.findByResolved(resolved, newestFirst(page, size)).map(FinancialAlertResponse::from);
    }

    /** Route interne (RG1) : le paiement CONFIRME s'il existe, sinon le plus récent ; 404 sans paiement. */
    @Transactional(readOnly = true)
    public PaymentStatusSummary byEnrollment(UUID enrollmentId) {
        List<Payment> found = payments.findByEnrollmentIdOrderByCreatedAtDesc(enrollmentId);
        return found.stream().filter(p -> p.getStatus() == PaymentStatus.CONFIRME).findFirst()
                .or(() -> found.stream().findFirst())
                .map(PaymentStatusSummary::from)
                .orElseThrow(() -> ApiException.notFound("Aucun paiement pour cette inscription."));
    }

    /** Scénario 4 : dossier rejeté après paiement → alerte financière (une seule par paiement) ; sans effet sinon. */
    @Transactional
    public void flagRejectedEnrollment(UUID enrollmentId) {
        payments.findByEnrollmentIdOrderByCreatedAtDesc(enrollmentId).stream()
                .filter(p -> p.getStatus() == PaymentStatus.CONFIRME)
                .findFirst()
                .filter(p -> !alerts.existsByPaymentIdAndType(p.getId(), FinancialAlert.REJECTED_AFTER_PAYMENT))
                .ifPresent(p -> alerts.save(FinancialAlert.rejectedAfterPayment(p)));
    }

    /** RG7 : confirmation ou refus annoncé à l'étudiant (dans l'application et par e-mail). */
    void notifyStudent(Payment payment) {
        String amount = formatAmount(payment.getAmount());
        PaymentNotification notification = payment.getStatus() == PaymentStatus.CONFIRME
                ? new PaymentNotification(payment.getStudentUserId(), payment.getStudentEmail(), "PAYMENT_CONFIRMED",
                        "Paiement confirmé", "Votre paiement de " + amount + " (" + payment.getPaymentRef()
                        + ") est confirmé. Votre dossier d'inscription peut maintenant être validé.", MDC.get("correlationId"))
                : new PaymentNotification(payment.getStudentUserId(), payment.getStudentEmail(), "PAYMENT_FAILED",
                        "Paiement refusé", "Votre paiement de " + amount + " (" + payment.getPaymentRef()
                        + ") a été refusé par l'opérateur. Aucun montant n'a été débité : vous pouvez réessayer depuis la page Paiements.",
                        MDC.get("correlationId"));
        events.publishEvent(notification);
        if (payment.getStatus() == PaymentStatus.CONFIRME) {
            events.publishEvent(new PaymentConfirmed(payment.getEnrollmentId(), payment.getPaymentRef(), MDC.get("correlationId")));
        }
    }

    static String formatAmount(long amount) {
        return String.format(Locale.ROOT, "%,d", amount).replace(',', ' ') + " FCFA";
    }

    private String nextReference() {
        int year = Year.now(ZoneId.of("Africa/Douala")).getValue();
        return String.format(Locale.ROOT, "PAY-%d-%05d", year, payments.nextReferenceNumber());
    }

    private static String checkedKey(String key) {
        if (key == null || key.isBlank()) {
            throw ApiException.unprocessable("VALIDATION_ERROR", "L'en-tête Idempotency-Key est obligatoire.");
        }
        String value = key.strip();
        if (value.length() < 8 || value.length() > 64) {
            throw ApiException.unprocessable("VALIDATION_ERROR", "L'en-tête Idempotency-Key doit compter de 8 à 64 caractères.");
        }
        return value;
    }

    private static void requireFinance(AppPrincipal principal) {
        if (principal == null || !principal.hasAnyRole(FINANCE)) {
            throw ApiException.forbidden("Action réservée à l'agent financier ou à l'administrateur.");
        }
    }

    private static Pageable newestFirst(int page, int size) {
        return PageRequest.of(Math.max(page, 0), Math.min(Math.max(size, 1), MAX_PAGE_SIZE),
                Sort.by(Sort.Direction.DESC, "createdAt"));
    }
}
