package cm.univ.dap417.enrollment.service;

import cm.univ.dap417.enrollment.client.PaymentClient;
import cm.univ.dap417.enrollment.client.StudentClient;
import cm.univ.dap417.enrollment.common.ApiException;
import cm.univ.dap417.enrollment.common.AppPrincipal;
import cm.univ.dap417.enrollment.domain.*;
import cm.univ.dap417.enrollment.dto.*;
import cm.univ.dap417.enrollment.repository.*;
import org.slf4j.MDC;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.*;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.List;
import java.util.Locale;
import java.util.UUID;

@Service
public class EnrollmentService {
    private final EnrollmentRepository enrollments;
    private final FormationRepository formations;
    private final EnrollmentHistoryRepository history;
    private final PaymentAlertOutboxRepository paymentAlerts;
    private final StudentClient students;
    private final PaymentClient payments;
    private final ApplicationEventPublisher events;

    public EnrollmentService(EnrollmentRepository enrollments, FormationRepository formations,
                             EnrollmentHistoryRepository history, PaymentAlertOutboxRepository paymentAlerts,
                             StudentClient students, PaymentClient payments, ApplicationEventPublisher events) {
        this.enrollments = enrollments;
        this.formations = formations;
        this.history = history;
        this.paymentAlerts = paymentAlerts;
        this.students = students;
        this.payments = payments;
        this.events = events;
    }

    @Transactional
    public EnrollmentResponse submit(EnrollmentSubmitRequest request, AppPrincipal principal) {
        requireStudent(principal);
        if (enrollments.existsByStudentUserIdAndAcademicYearAndStatusNot(
                principal.userId(), request.academicYear(), EnrollmentStatus.REJETE)) {
            throw ApiException.conflict("ACTIVE_ENROLLMENT_EXISTS", "Une demande active existe déjà pour cette année académique.");
        }

        Formation formation = formations.findById(request.formationId()).filter(Formation::isActive)
                .orElseThrow(() -> ApiException.notFound("Formation introuvable ou inactive."));
        if (!formation.isOpenOn(today())) {
            throw ApiException.unprocessable("ENROLLMENT_CLOSED", "Les inscriptions en " + formation.getTitle()
                    + " sont closes depuis le " + CLOSING_DAY.format(formation.getClosesOn()) + ".");
        }
        DossierSummary dossier = students.getDossierSummary(principal.userId(), MDC.get("correlationId"));

        Enrollment enrollment = new Enrollment();
        enrollment.setStudentUserId(principal.userId());
        enrollment.setMatricule(dossier.matricule());
        enrollment.setFormation(formation);
        enrollment.setAcademicYear(request.academicYear());
        enrollment.setType(request.type());
        boolean provided = dossier.missingDocs().isEmpty();
        enrollment.setStatus(provided ? EnrollmentStatus.SOUMIS : EnrollmentStatus.INCOMPLET);
        Enrollment saved = enrollments.saveAndFlush(enrollment);

        String comment = provided ? "Demande soumise." : "Pièces manquantes ou refusées : " + labels(dossier.missingDocs());
        addHistory(saved, null, saved.getStatus(), principal.userId(), comment);
        notifyStatus(saved, dossier.email());
        return EnrollmentResponse.from(saved);
    }

    @Transactional
    public EnrollmentResponse takeForReview(UUID id, AppPrincipal principal) {
        requireAgent(principal);
        Enrollment enrollment = find(id);
        ensureNotFinal(enrollment);
        if (enrollment.getStatus() != EnrollmentStatus.SOUMIS) {
            // Amélioration 24 : un autre agent l'a prise entre-temps ; on dit qui.
            if (enrollment.getStatus() == EnrollmentStatus.EN_COURS_VERIFICATION && enrollment.getReviewerName() != null
                    && !principal.userId().equals(enrollment.getReviewerId())) {
                throw ApiException.conflict("INVALID_STATE", "Cette demande est déjà prise en charge par "
                        + enrollment.getReviewerName() + ".");
            }
            throw ApiException.conflict("INVALID_STATE", "Seules les demandes SOUMIS peuvent être prises en charge.");
        }
        enrollment.assignReviewer(principal.userId(), principal.displayName(), Instant.now());
        transition(enrollment, EnrollmentStatus.EN_COURS_VERIFICATION, principal.userId(),
                "Dossier pris en charge par " + principal.displayName() + ".");
        notifyStatus(enrollment, null);
        return EnrollmentResponse.from(enrollment);
    }

    @Transactional(noRollbackFor = ApiException.class)
    public EnrollmentResponse decide(UUID id, DecisionRequest request, AppPrincipal principal) {
        requireAgent(principal);
        Enrollment enrollment = find(id);
        ensureNotFinal(enrollment);
        String decision = request.decision().trim().toUpperCase(Locale.ROOT);
        if ("VALIDER".equals(decision)) return validate(enrollment, principal);
        if ("REJETER".equals(decision)) return reject(enrollment, request.reason(), principal);
        throw ApiException.unprocessable("INVALID_DECISION", "La décision doit être VALIDER ou REJETER.");
    }

    private EnrollmentResponse validate(Enrollment enrollment, AppPrincipal principal) {
        if (enrollment.getStatus() == EnrollmentStatus.INCOMPLET) {
            throw ApiException.unprocessable("INCOMPLETE_DOSSIER",
                    "Un dossier incomplet ne peut pas être validé : l'étudiant doit d'abord déposer les pièces manquantes.");
        }
        if (enrollment.getStatus() != EnrollmentStatus.EN_COURS_VERIFICATION) {
            throw ApiException.conflict("INVALID_STATE", "Le dossier doit être EN_COURS_VERIFICATION avant une décision.");
        }

        // RG2 : la conformité est revérifiée auprès du référentiel avant toute validation.
        DossierSummary dossier = students.getDossierSummary(enrollment.getStudentUserId(), MDC.get("correlationId"));
        if (!dossier.missingDocs().isEmpty()) {
            transition(enrollment, EnrollmentStatus.INCOMPLET, principal.userId(),
                    "Pièces manquantes ou refusées : " + labels(dossier.missingDocs()));
            notifyStatus(enrollment, dossier.email());
            throw ApiException.unprocessable("INCOMPLETE_DOSSIER",
                    "Dossier incomplet : " + labels(dossier.missingDocs()) + ".");
        }
        if (!dossier.allDocsCompliant()) {
            throw ApiException.unprocessable("INCOMPLETE_DOSSIER",
                    "Vérifiez d'abord chaque pièce : toutes doivent être conformes avant la validation.");
        }

        // RG1 (cahier de conception p.5 et p.14) : en cas de panne de Paiements,
        // le dossier reste EN_COURS_VERIFICATION ; aucune transition vers A_VERIFIER.
        PaymentInfo payment = payments.getPaymentByEnrollment(enrollment.getId(), MDC.get("correlationId"));
        if (payment == null || !"CONFIRME".equalsIgnoreCase(payment.status())) {
            throw ApiException.conflict("PAYMENT_NOT_CONFIRMED",
                    "La validation est impossible tant que le paiement associé n'est pas CONFIRME.");
        }

        enrollment.setPaymentRef(payment.paymentRef());
        enrollment.setDecidedBy(principal.userId());
        enrollment.setDecidedAt(Instant.now());
        transition(enrollment, EnrollmentStatus.VALIDE, principal.userId(),
                "Inscription validée après vérification du paiement CONFIRME.");
        notifyStatus(enrollment, dossier.email());
        return EnrollmentResponse.from(enrollment);
    }

    private EnrollmentResponse reject(Enrollment enrollment, String reason, AppPrincipal principal) {
        if (enrollment.getStatus() != EnrollmentStatus.EN_COURS_VERIFICATION) {
            throw ApiException.conflict("INVALID_STATE",
                    "Le dossier doit être EN_COURS_VERIFICATION avant une décision de rejet.");
        }
        if (reason == null || reason.isBlank()) {
            throw ApiException.unprocessable("REJECTION_REASON_REQUIRED", "Un motif obligatoire doit accompagner le rejet.");
        }

        PaymentInfo payment = null;
        boolean paymentVerified = false;
        try {
            payment = payments.getPaymentByEnrollment(enrollment.getId(), MDC.get("correlationId"));
            paymentVerified = true;
        } catch (ApiException ex) {
            // Bug M2-10 : une panne de Paiements ne doit pas empêcher la décision de rejet.
            if (ex.getStatus() != HttpStatus.SERVICE_UNAVAILABLE) throw ex;
        }

        boolean paid = paymentVerified && payment != null && "CONFIRME".equalsIgnoreCase(payment.status());
        if (paid) enrollment.setPaymentRef(payment.paymentRef());
        enrollment.setRejectionReason(reason.trim());
        enrollment.setDecidedBy(principal.userId());
        enrollment.setDecidedAt(Instant.now());

        String auditComment;
        if (paid) {
            auditComment = "Rejet après paiement confirmé : remboursement hors périmètre, signalement financier mis en file.";
        } else if (!paymentVerified) {
            auditComment = "Demande rejetée : " + reason.trim() + " ; paiement non vérifié (service indisponible), signalement financier différé.";
        } else {
            auditComment = "Demande rejetée : " + reason.trim();
        }
        transition(enrollment, EnrollmentStatus.REJETE, principal.userId(), auditComment);

        String email = null;
        try {
            email = students.getDossierSummary(enrollment.getStudentUserId(), MDC.get("correlationId")).email();
        } catch (ApiException ignored) {
            // La décision reste enregistrée même si le référentiel étudiant est momentanément indisponible.
        }
        notifyStatus(enrollment, email);

        if (paid || !paymentVerified) {
            String message = paid
                    ? "Inscription " + enrollment.getId() + " rejetée alors que le paiement " + payment.paymentRef() +
                      " est CONFIRME. Aucun remboursement automatique n'est effectué dans le périmètre du prototype."
                    : "Inscription " + enrollment.getId() + " rejetée ; le paiement n'a pas pu être vérifié. " +
                      "Une vérification financière différée est demandée.";
            PaymentAlertOutbox outbox = paymentAlerts.save(new PaymentAlertOutbox(enrollment.getId(), MDC.get("correlationId")));
            events.publishEvent(new PaymentAlertOutboxQueued(outbox.getId(), message, MDC.get("correlationId")));
        }
        return EnrollmentResponse.from(enrollment);
    }

    @Transactional
    public EnrollmentResponse resubmit(UUID id, AppPrincipal principal) {
        Enrollment enrollment = find(id);
        if (!enrollment.getStudentUserId().equals(principal.userId())) {
            throw ApiException.forbidden("Cette inscription ne vous appartient pas.");
        }
        if (enrollment.getStatus() != EnrollmentStatus.INCOMPLET) {
            throw ApiException.conflict("INVALID_STATE", "Seul un dossier INCOMPLET peut être soumis à nouveau.");
        }
        DossierSummary dossier = students.getDossierSummary(principal.userId(), MDC.get("correlationId"));
        if (!dossier.missingDocs().isEmpty()) {
            throw ApiException.unprocessable("INCOMPLETE_DOSSIER",
                    "Pièces encore manquantes ou refusées : " + labels(dossier.missingDocs())
                            + ". Déposez-les depuis « Mes pièces ».");
        }
        enrollment.setMatricule(dossier.matricule());
        enrollment.setResubmittedAt(Instant.now());
        // Contrat d’équipe : un dossier complété revient à SOUMIS avant une nouvelle prise en charge.
        transition(enrollment, EnrollmentStatus.SOUMIS, principal.userId(),
                "Dossier complété par l'étudiant ; nouvelle soumission.");
        notifyStatus(enrollment, dossier.email());
        return EnrollmentResponse.from(enrollment);
    }

    @Transactional(readOnly = true)
    public Page<EnrollmentResponse> myEnrollments(AppPrincipal principal, Pageable pageable) {
        requireStudent(principal);
        return enrollments.findByStudentUserIdOrderByCreatedAtDesc(principal.userId(), safePage(pageable))
                .map(EnrollmentResponse::from);
    }

    /**
     * Pièce vérifiée par l'agent (appel interne du service Étudiants).
     * Refusée : la demande active SOUMIS ou EN_COURS_VERIFICATION passe INCOMPLET, motif dans l'historique.
     * Acceptée : une demande INCOMPLET dont plus aucune pièce n'est absente ni refusée repasse SOUMIS.
     */
    @Transactional
    public void documentReviewed(DocumentReviewedEvent event) {
        Enrollment enrollment = enrollments.findFirstByStudentUserIdAndStatusNotInOrderByCreatedAtDesc(
                event.studentUserId(), List.of(EnrollmentStatus.VALIDE, EnrollmentStatus.REJETE)).orElse(null);
        if (enrollment == null) return;
        String document = labels(List.of(event.docType()));
        EnrollmentStatus status = enrollment.getStatus();

        if ("NON_CONFORME".equals(event.status())
                && (status == EnrollmentStatus.SOUMIS || status == EnrollmentStatus.EN_COURS_VERIFICATION)) {
            DossierSummary dossier = students.getDossierSummary(event.studentUserId(), MDC.get("correlationId"));
            String reason = event.reason() == null || event.reason().isBlank() ? "" : " — motif : " + event.reason().trim();
            transition(enrollment, EnrollmentStatus.INCOMPLET, event.reviewedBy(), "Pièce refusée : " + document + reason);
            notifyStatus(enrollment, dossier.email());
        } else if ("CONFORME".equals(event.status()) && status == EnrollmentStatus.INCOMPLET) {
            DossierSummary dossier = students.getDossierSummary(event.studentUserId(), MDC.get("correlationId"));
            if (dossier.missingDocs().isEmpty()) {
                transition(enrollment, EnrollmentStatus.SOUMIS, event.reviewedBy(),
                        "Pièce acceptée par l'agent : " + document + ". Le dossier est de nouveau complet.");
                notifyStatus(enrollment, dossier.email());
            }
        }
    }

    /** Route interne : contexte d'une demande pour le service Paiements ; 404 si elle n'existe pas. */
    @Transactional(readOnly = true)
    public cm.univ.dap417.enrollment.dto.PaymentContext paymentContext(UUID id) {
        Enrollment enrollment = enrollments.findById(id)
                .orElseThrow(() -> ApiException.notFound("Demande d'inscription introuvable."));
        return new cm.univ.dap417.enrollment.dto.PaymentContext(enrollment.getId(), enrollment.getStudentUserId(),
                enrollment.getStatus().name(), enrollment.getFormation().getTuitionFee().longValue(),
                enrollment.getFormation().getTitle(), enrollment.getAcademicYear());
    }

    /**
     * Paiement confirmé (route interne appelée par Paiements) : la référence est gardée sur la demande et tracée dans
     * l'historique, pour que l'agent voie « frais payés » sans tenter une validation. Idempotent ; sans effet sur une
     * demande inconnue ou déjà décidée.
     */
    @Transactional
    public void paymentConfirmed(cm.univ.dap417.enrollment.dto.PaymentConfirmedEvent event) {
        Enrollment enrollment = enrollments.findById(event.enrollmentId()).orElse(null);
        if (enrollment == null || enrollment.getStatus().isFinal()
                || event.paymentRef().equals(enrollment.getPaymentRef())) {
            return;
        }
        enrollment.setPaymentRef(event.paymentRef());
        enrollments.save(enrollment);
        history.save(EnrollmentHistory.payment(enrollment.getId(), enrollment.getStatus().name(),
                "Frais d'inscription payés : paiement " + event.paymentRef() + " confirmé.", MDC.get("correlationId")));
    }

    @Transactional(readOnly = true)
    public EnrollmentResponse getById(UUID id, AppPrincipal principal) {
        Enrollment enrollment = find(id);
        if (!enrollment.getStudentUserId().equals(principal.userId()) && !principal.isStaff()) {
            throw ApiException.forbidden("Vous ne pouvez consulter que votre propre dossier.");
        }
        List<EnrollmentHistoryResponse> auditTrail = history.findByEnrollmentIdOrderByCreatedAtAsc(id)
                .stream().map(EnrollmentHistoryResponse::from).toList();
        return EnrollmentResponse.from(enrollment, auditTrail);
    }

    @Transactional(readOnly = true)
    public List<EnrollmentHistoryResponse> history(UUID id, AppPrincipal principal) {
        Enrollment enrollment = find(id);
        if (!enrollment.getStudentUserId().equals(principal.userId()) && !principal.isStaff()) {
            throw ApiException.forbidden("Vous ne pouvez consulter que l'historique de votre propre dossier.");
        }
        return history.findByEnrollmentIdOrderByCreatedAtAsc(id).stream().map(EnrollmentHistoryResponse::from).toList();
    }

    @Transactional(readOnly = true)
    public Page<EnrollmentResponse> list(EnrollmentStatus status, String academicYear, String q, boolean newestFirst,
            Pageable pageable, AppPrincipal principal) {
        requireAgent(principal);
        Pageable safe = safePage(pageable);
        // File de traitement : les plus anciennes d'abord (contrat), sauf demande explicite.
        Sort order = Sort.by(newestFirst ? Sort.Direction.DESC : Sort.Direction.ASC, "createdAt");
        var filter = org.springframework.data.jpa.domain.Specification.allOf(
                EnrollmentSpecifications.hasStatus(status),
                EnrollmentSpecifications.inAcademicYear(academicYear),
                EnrollmentSpecifications.matches(q));
        return enrollments.findAll(filter, PageRequest.of(safe.getPageNumber(), safe.getPageSize(), order))
                .map(EnrollmentResponse::from);
    }

    @Transactional(readOnly = true)
    public EnrollmentStatsResponse stats(AppPrincipal principal) {
        requireAgent(principal);
        var counts = new java.util.EnumMap<EnrollmentStatus, Long>(EnrollmentStatus.class);
        for (EnrollmentStatus status : EnrollmentStatus.values()) {
            counts.put(status, 0L);
        }
        for (Object[] row : enrollments.countByStatus()) {
            counts.put((EnrollmentStatus) row[0], (Long) row[1]);
        }
        return new EnrollmentStatsResponse(counts);
    }

    @Transactional(readOnly = true)
    public List<FormationResponse> formations(AppPrincipal principal) {
        // Catalogue public : aucun rôle ni authentification ne sont requis.
        // Amélioration 22 : les formations dont la date limite est passée ne sont plus proposées.
        java.time.LocalDate today = today();
        return formations.findByActiveTrueOrderByCodeAsc().stream().filter(f -> f.isOpenOn(today))
                .map(FormationResponse::from).toList();
    }

    /** Jour courant à Douala : la date limite est un jour du calendrier local. */
    static final java.time.ZoneId ZONE = java.time.ZoneId.of("Africa/Douala");
    private static final java.time.format.DateTimeFormatter CLOSING_DAY =
            java.time.format.DateTimeFormatter.ofPattern("d MMMM yyyy", java.util.Locale.FRENCH);

    private static java.time.LocalDate today() {
        return java.time.LocalDate.now(ZONE);
    }

    private Enrollment find(UUID id) {
        return enrollments.findById(id).orElseThrow(() -> ApiException.notFound("Demande d'inscription introuvable."));
    }

    private void ensureNotFinal(Enrollment enrollment) {
        if (enrollment.getStatus().isFinal()) {
            throw ApiException.conflict("FINAL_STATE", "Une demande déjà VALIDE ou REJETE ne peut plus être modifiée.");
        }
    }

    private void requireStudent(AppPrincipal principal) {
        if (principal == null || !principal.hasRole("ROLE_STUDENT"))
            throw ApiException.forbidden("Cette opération est réservée à l'étudiant connecté.");
    }

    /**
     * Amélioration 19 : l'agent écrit à l'étudiant. Le message est tracé dans l'historique (RG5)
     * sans changer le statut, puis notifié à l'étudiant (RG7).
     */
    @Transactional
    public EnrollmentHistoryResponse sendMessage(UUID id, StudentMessageRequest request, AppPrincipal principal) {
        requireAgent(principal);
        Enrollment enrollment = find(id);
        String text = request.message().strip();
        EnrollmentHistory saved = history.save(EnrollmentHistory.message(enrollment.getId(),
                enrollment.getStatus().name(), principal.userId(), text, MDC.get("correlationId")));
        clearStudentReply(enrollment);
        events.publishEvent(new EnrollmentNotificationRequested(enrollment.getStudentUserId(), studentEmail(enrollment),
                "ENROLLMENT_MESSAGE", "Message du service des inscriptions", text, MDC.get("correlationId")));
        return EnrollmentHistoryResponse.from(saved);
    }

    /**
     * Amélioration 20 : l'étudiant répond au service des inscriptions depuis « Mon dossier ».
     * Possible seulement après un message de l'agent et tant que la demande n'est pas décidée.
     * La réponse est tracée (kind = REPLY) et signalée dans la file de l'agent (studentRepliedAt).
     */
    @Transactional
    public EnrollmentHistoryResponse reply(UUID id, StudentMessageRequest request, AppPrincipal principal) {
        requireStudent(principal);
        Enrollment enrollment = find(id);
        if (!enrollment.getStudentUserId().equals(principal.userId())) {
            throw ApiException.forbidden("Cette inscription ne vous appartient pas.");
        }
        ensureNotFinal(enrollment);
        if (!history.existsByEnrollmentIdAndKind(enrollment.getId(), EnrollmentHistory.KIND_MESSAGE)) {
            throw ApiException.conflict("NO_MESSAGE_TO_REPLY",
                    "Vous pourrez répondre dès que le service des inscriptions vous aura écrit.");
        }
        EnrollmentHistory saved = history.save(EnrollmentHistory.reply(enrollment.getId(),
                enrollment.getStatus().name(), principal.userId(), request.message().strip(), MDC.get("correlationId")));
        enrollment.setStudentRepliedAt(Instant.now());
        enrollments.save(enrollment);
        return EnrollmentHistoryResponse.from(saved);
    }

    /** L'agent a répondu ou agi : la réponse de l'étudiant n'est plus « à lire ». */
    private void clearStudentReply(Enrollment enrollment) {
        if (enrollment.getStudentRepliedAt() != null) {
            enrollment.setStudentRepliedAt(null);
            enrollments.save(enrollment);
        }
    }

    /** Adresse de l'étudiant pour l'e-mail ; Étudiants injoignable : notification dans l'application seulement. */
    private String studentEmail(Enrollment enrollment) {
        try {
            return students.getDossierSummary(enrollment.getStudentUserId(), MDC.get("correlationId")).email();
        } catch (RuntimeException e) {
            return null;
        }
    }

    private void requireAgent(AppPrincipal principal) {
        if (principal == null || (!principal.hasRole("ROLE_INSCRIPTION_AGENT") && !principal.hasRole("ROLE_ADMIN")))
            throw ApiException.forbidden("Action réservée à l'agent des inscriptions ou à l'administrateur.");
    }

    private void transition(Enrollment enrollment, EnrollmentStatus next, UUID actor, String comment) {
        EnrollmentStatus previous = enrollment.getStatus();
        if (previous != null && !previous.canTransitionTo(next)) {
            throw ApiException.conflict("INVALID_TRANSITION", "Transition interdite : " + previous + " vers " + next + ".");
        }
        enrollment.setStatus(next);
        if (actor != null && !actor.equals(enrollment.getStudentUserId())) {
            enrollment.setStudentRepliedAt(null);
        }
        enrollments.save(enrollment);
        addHistory(enrollment, previous, next, actor, comment);
    }

    private void addHistory(Enrollment enrollment, EnrollmentStatus from, EnrollmentStatus to,
                            UUID actor, String comment) {
        history.save(new EnrollmentHistory(enrollment.getId(), from == null ? null : from.name(), to.name(),
                actor, comment, MDC.get("correlationId")));
    }

    private void notifyStatus(Enrollment enrollment, String email) {
        String eventType = switch (enrollment.getStatus()) {
            case SOUMIS -> "ENROLLMENT_SUBMITTED";
            case INCOMPLET -> "ENROLLMENT_INCOMPLETE";
            case EN_COURS_VERIFICATION -> "ENROLLMENT_IN_REVIEW";
            case VALIDE -> "ENROLLMENT_VALIDATED";
            case REJETE -> "ENROLLMENT_REJECTED";
            case A_VERIFIER -> "ENROLLMENT_IN_REVIEW";
        };
        events.publishEvent(new EnrollmentNotificationRequested(enrollment.getStudentUserId(), email, eventType,
                "Mise à jour de votre inscription",
                "Votre demande " + enrollment.getId() + " est maintenant au statut " + enrollment.getStatus() + ".",
                MDC.get("correlationId")));
    }

    private Pageable safePage(Pageable pageable) {
        int page = Math.max(pageable.getPageNumber(), 0);
        int size = Math.min(Math.max(pageable.getPageSize(), 1), 20);
        return PageRequest.of(page, size, Sort.by(Sort.Direction.DESC, "createdAt"));
    }

    private static final java.util.Map<String, String> DOCUMENT_LABELS = java.util.Map.of(
            "CNI", "carte nationale d'identité",
            "BACCALAUREAT", "diplôme du baccalauréat",
            "RELEVE_NOTES", "relevé de notes",
            "PHOTO", "photo d'identité");

    /** « CNI, PHOTO » → « carte nationale d'identité, photo d'identité ». */
    static String labels(java.util.List<String> docTypes) {
        return String.join(", ", docTypes.stream().map(t -> DOCUMENT_LABELS.getOrDefault(t, t)).toList());
    }
}
