package cm.univ.dap417.enrollment.service;

import cm.univ.dap417.enrollment.client.StudentClient;
import cm.univ.dap417.enrollment.domain.Enrollment;
import cm.univ.dap417.enrollment.domain.EnrollmentStatus;
import cm.univ.dap417.enrollment.repository.EnrollmentRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Duration;
import java.time.Instant;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.EnumMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * Amélioration 21 : relances automatiques, une fois par jour.
 * <ul>
 *   <li>l'étudiant dont le dossier est INCOMPLET depuis 3 jours, puis 7 jours, reçoit un rappel (e-mail et application) ;</li>
 *   <li>l'agent des inscriptions reçoit le nombre de demandes qui attendent une action depuis plus de 3 jours ;</li>
 *   <li>amélioration 22 : l'étudiant dont le dossier est encore incomplet 3 jours avant la clôture de sa formation est prévenu.</li>
 * </ul>
 * Les envois passent par le service Notifications, après validation de la transaction (best effort).
 */
@Service
public class ReminderService {
    private static final Logger log = LoggerFactory.getLogger(ReminderService.class);
    static final Duration FIRST_REMINDER = Duration.ofDays(3);
    static final Duration SECOND_REMINDER = Duration.ofDays(7);
    /** Même seuil que l'étiquette « ancienne » de la file (OLD_AFTER_DAYS côté front). */
    static final Duration WAITING_TOO_LONG = Duration.ofDays(3);
    /** Amélioration 22 : prévenir quand la clôture est dans 3 jours ou moins. */
    static final int CLOSING_NOTICE_DAYS = 3;
    private static final List<EnrollmentStatus> AGENT_TODO =
            List.of(EnrollmentStatus.SOUMIS, EnrollmentStatus.EN_COURS_VERIFICATION, EnrollmentStatus.A_VERIFIER);
    private static final Map<EnrollmentStatus, String> TODO_LABELS = Map.of(
            EnrollmentStatus.SOUMIS, "à prendre en charge",
            EnrollmentStatus.EN_COURS_VERIFICATION, "en vérification",
            EnrollmentStatus.A_VERIFIER, "paiement à confirmer");
    private static final DateTimeFormatter DAY =
            DateTimeFormatter.ofPattern("d MMMM", Locale.FRENCH).withZone(ZoneId.of("Africa/Douala"));

    private final EnrollmentRepository enrollments;
    private final StudentClient students;
    private final ApplicationEventPublisher events;
    private final boolean enabled;
    private final String agentUserId;
    private final String agentEmail;

    public ReminderService(EnrollmentRepository enrollments, StudentClient students, ApplicationEventPublisher events,
                           @Value("${app.reminders.enabled:true}") boolean enabled,
                           @Value("${partners.notifications.enrollment-agent-user-id:}") String agentUserId,
                           @Value("${partners.notifications.enrollment-agent-email:}") String agentEmail) {
        this.enrollments = enrollments;
        this.students = students;
        this.events = events;
        this.enabled = enabled;
        this.agentUserId = agentUserId;
        this.agentEmail = agentEmail;
    }

    /** Chaque matin (8 h, heure de Douala par défaut). */
    @Scheduled(cron = "${app.reminders.cron:0 0 8 * * *}", zone = "${app.reminders.zone:Africa/Douala}")
    public void daily() {
        if (enabled) {
            Report report = run(Instant.now());
            log.info("Relances : {} étudiant(s) relancé(s), {} demande(s) en attente signalée(s) à l'agent, {} avant clôture.",
                    report.studentReminders(), report.waitingForAgent(), report.closingReminders());
        }
    }

    public record Report(int studentReminders, int waitingForAgent, int closingReminders) { }

    @Transactional
    public Report run(Instant now) {
        String correlationId = "reminder-" + UUID.randomUUID();
        return new Report(remindStudents(now, correlationId), digestForAgent(now, correlationId),
                remindBeforeClosing(now, correlationId));
    }

    private int remindStudents(Instant now, String correlationId) {
        int sent = 0;
        for (Enrollment enrollment : enrollments.findByStatusInAndStatusChangedAtBeforeOrderByStatusChangedAtAsc(
                List.of(EnrollmentStatus.INCOMPLET), now.minus(FIRST_REMINDER))) {
            boolean secondDue = !enrollment.getStatusChangedAt().isAfter(now.minus(SECOND_REMINDER));
            int due = secondDue ? 2 : 1;
            if (enrollment.getIncompleteReminders() >= due) continue;
            long days = Duration.between(enrollment.getStatusChangedAt(), now).toDays();
            String message = "Votre dossier d'inscription (" + enrollment.getFormation().getCode() + ", "
                    + enrollment.getAcademicYear() + ") est incomplet depuis " + days + " jours. "
                    + "Remplacez les pièces demandées puis soumettez-le à nouveau : il ne peut pas être examiné avant.";
            events.publishEvent(new EnrollmentNotificationRequested(enrollment.getStudentUserId(),
                    studentEmail(enrollment, correlationId), "ENROLLMENT_REMINDER",
                    "Rappel : votre dossier est incomplet", message, correlationId));
            enrollment.setIncompleteReminders(due);
            enrollments.save(enrollment);
            sent++;
        }
        return sent;
    }

    private int digestForAgent(Instant now, String correlationId) {
        List<Enrollment> waiting = enrollments.findByStatusInAndStatusChangedAtBeforeOrderByStatusChangedAtAsc(
                AGENT_TODO, now.minus(WAITING_TOO_LONG));
        if (waiting.isEmpty()) return 0;
        if (agentUserId == null || agentUserId.isBlank()) {
            log.warn("Récapitulatif de l'agent à configurer : renseigner ENROLLMENT_AGENT_USER_ID ({} demandes en attente).",
                    waiting.size());
            return waiting.size();
        }
        Map<EnrollmentStatus, Integer> counts = new EnumMap<>(EnrollmentStatus.class);
        waiting.forEach(e -> counts.merge(e.getStatus(), 1, Integer::sum));
        StringBuilder detail = new StringBuilder();
        for (EnrollmentStatus status : AGENT_TODO) {
            Integer count = counts.get(status);
            if (count != null) {
                if (!detail.isEmpty()) detail.append(", ");
                detail.append(count).append(' ').append(TODO_LABELS.get(status));
            }
        }
        Enrollment oldest = waiting.get(0);
        String message = waiting.size() + (waiting.size() > 1 ? " demandes attendent" : " demande attend")
                + " une action depuis plus de 3 jours : " + detail + ". La plus ancienne : "
                + oldest.getMatricule() + " (depuis le " + DAY.format(oldest.getStatusChangedAt()) + ").";
        events.publishEvent(new EnrollmentNotificationRequested(UUID.fromString(agentUserId), agentEmail,
                "AGENT_DIGEST", "Demandes d'inscription en attente", message, correlationId));
        return waiting.size();
    }

    private int remindBeforeClosing(Instant now, String correlationId) {
        java.time.LocalDate today = java.time.LocalDate.ofInstant(now, ZoneId.of("Africa/Douala"));
        int sent = 0;
        for (Enrollment enrollment : enrollments.findByStatusAndClosingReminderSentFalseAndFormationClosesOnBetween(
                EnrollmentStatus.INCOMPLET, today, today.plusDays(CLOSING_NOTICE_DAYS))) {
            java.time.LocalDate closesOn = enrollment.getFormation().getClosesOn();
            long days = java.time.temporal.ChronoUnit.DAYS.between(today, closesOn);
            String when = days == 0 ? "aujourd'hui" : days == 1 ? "demain" : "dans " + days + " jours";
            String message = "Les inscriptions en " + enrollment.getFormation().getTitle() + " ferment " + when
                    + " (" + DAY.format(closesOn) + " inclus) et votre dossier est encore incomplet. "
                    + "Remplacez les pièces demandées et soumettez-le à nouveau avant cette date.";
            events.publishEvent(new EnrollmentNotificationRequested(enrollment.getStudentUserId(),
                    studentEmail(enrollment, correlationId), "ENROLLMENT_REMINDER",
                    "Clôture des inscriptions " + when, message, correlationId));
            enrollment.setClosingReminderSent(true);
            enrollments.save(enrollment);
            sent++;
        }
        return sent;
    }

    private String studentEmail(Enrollment enrollment, String correlationId) {
        try {
            return students.getDossierSummary(enrollment.getStudentUserId(), correlationId).email();
        } catch (RuntimeException e) {
            return null;
        }
    }
}
