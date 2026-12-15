package cm.univ.dap417.enrollment.service;

import cm.univ.dap417.enrollment.client.PaymentClient;
import cm.univ.dap417.enrollment.client.StudentClient;
import cm.univ.dap417.enrollment.common.ApiException;
import cm.univ.dap417.enrollment.common.AppPrincipal;
import cm.univ.dap417.enrollment.domain.Enrollment;
import cm.univ.dap417.enrollment.domain.EnrollmentStatus;
import cm.univ.dap417.enrollment.domain.EnrollmentType;
import cm.univ.dap417.enrollment.domain.Formation;
import cm.univ.dap417.enrollment.dto.*;
import cm.univ.dap417.enrollment.repository.EnrollmentHistoryRepository;
import cm.univ.dap417.enrollment.repository.EnrollmentRepository;
import cm.univ.dap417.enrollment.repository.FormationRepository;
import cm.univ.dap417.enrollment.repository.PaymentAlertOutboxRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.PostgreSQLContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;

import java.math.BigDecimal;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@SpringBootTest
@Testcontainers(disabledWithoutDocker = true)
class EnrollmentOrchestrationTest {
    @Container
    static final PostgreSQLContainer<?> POSTGRES = new PostgreSQLContainer<>("postgres:16")
            .withDatabaseName("university_test")
            .withUsername("test")
            .withPassword("test");

    @DynamicPropertySource
    static void databaseProperties(DynamicPropertyRegistry registry) {
        registry.add("spring.datasource.url", () -> POSTGRES.getJdbcUrl() + "?currentSchema=schema_enrollments");
        registry.add("spring.datasource.username", POSTGRES::getUsername);
        registry.add("spring.datasource.password", POSTGRES::getPassword);
        registry.add("spring.flyway.create-schemas", () -> "true");
        registry.add("spring.flyway.schemas", () -> "schema_enrollments");
        registry.add("spring.flyway.default-schema", () -> "schema_enrollments");
        // Amélioration 21 : destinataire du récapitulatif quotidien (le compte agent des tests).
        registry.add("partners.notifications.enrollment-agent-user-id", () -> "00000000-0000-4000-8000-000000000002");
        registry.add("partners.notifications.enrollment-agent-email", () -> "agent@test.local");
    }

    @Autowired EnrollmentService service;
    @Autowired EnrollmentRepository enrollments;
    @Autowired FormationRepository formations;
    @Autowired EnrollmentHistoryRepository history;
    @Autowired PaymentAlertOutboxRepository paymentAlerts;
    @MockitoBean StudentClient students;
    @MockitoBean PaymentClient payments;
    @MockitoBean cm.univ.dap417.enrollment.client.EnrollmentNotificationClient notifications;
    @Autowired ReminderService reminders;

    private final UUID studentId = UUID.fromString("00000000-0000-4000-8000-000000000001");
    private final UUID agentId = UUID.fromString("00000000-0000-4000-8000-000000000002");
    private final AppPrincipal student = new AppPrincipal(studentId, "student@test.local", Set.of("ROLE_STUDENT"));
    private final AppPrincipal agent = new AppPrincipal(agentId, "agent@test.local", Set.of("ROLE_INSCRIPTION_AGENT"));
    private UUID formationId;

    @BeforeEach
    void setUp() {
        paymentAlerts.deleteAll();
        history.deleteAll();
        enrollments.deleteAll();
        Formation formation = new Formation();
        formation.setId(UUID.fromString("11111111-1111-4111-8111-111111111111"));
        formation.setCode("TEST-L3");
        formation.setTitle("Informatique — Licence 3");
        formation.setAcademicYear("2026-2027");
        formation.setTuitionFee(new BigDecimal("250000.00"));
        formation.setActive(true);
        formation = formations.save(formation);
        formationId = formation.getId();
        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local", java.util.List.of(), true));
        when(payments.getPaymentByEnrollment(any(UUID.class), nullable(String.class))).thenReturn(new PaymentInfo("PAY-TEST-001", "CONFIRME"));
    }

    @Test
    void rg6RejectsSecondActiveRequestForSameYear() {
        service.submit(request(), student);
        assertThatThrownBy(() -> service.submit(request(), student))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Une demande active existe déjà");
    }

    @Test
    void paymentOutageKeepsEnrollmentInReviewAndCanBeRetried() {
        EnrollmentResponse submitted = service.submit(request(), student);
        service.takeForReview(submitted.id(), agent);
        when(payments.getPaymentByEnrollment(eq(submitted.id()), nullable(String.class)))
                .thenThrow(ApiException.unavailable("payment service down"));

        assertThatThrownBy(() -> service.decide(submitted.id(), new DecisionRequest("VALIDER", null), agent))
                .isInstanceOf(ApiException.class);
        Enrollment afterFailure = enrollments.findById(submitted.id()).orElseThrow();
        assertThat(afterFailure.getStatus()).isEqualTo(EnrollmentStatus.EN_COURS_VERIFICATION);

        when(payments.getPaymentByEnrollment(eq(submitted.id()), nullable(String.class)))
                .thenReturn(new PaymentInfo("PAY-TEST-001", "CONFIRME"));
        EnrollmentResponse validated = service.decide(submitted.id(), new DecisionRequest("VALIDER", null), agent);
        assertThat(validated.status()).isEqualTo(EnrollmentStatus.VALIDE);
    }

    @Test
    void validatedEnrollmentCannotBeDecidedTwice() {
        EnrollmentResponse submitted = service.submit(request(), student);
        service.takeForReview(submitted.id(), agent);
        service.decide(submitted.id(), new DecisionRequest("VALIDER", null), agent);
        assertThatThrownBy(() -> service.decide(submitted.id(), new DecisionRequest("VALIDER", null), agent))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("ne peut plus être modifiée");
    }

    @Test
    void incompleteFolderCannotBeValidated() {
        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local", java.util.List.of("CNI"), false));
        EnrollmentResponse submitted = service.submit(request(), student);
        assertThat(submitted.status()).isEqualTo(EnrollmentStatus.INCOMPLET);
        assertThatThrownBy(() -> service.decide(submitted.id(), new DecisionRequest("VALIDER", null), agent))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("ne peut pas être validé");
    }

    @Test
    void uploadedDocumentsAwaitingReviewAllowSubmissionButNotValidation() {
        // Les 4 pièces sont déposées mais pas encore vérifiées par l'agent (EN_ATTENTE).
        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local", java.util.List.of(), false));
        EnrollmentResponse submitted = service.submit(request(), student);
        assertThat(submitted.status()).isEqualTo(EnrollmentStatus.SOUMIS);

        service.takeForReview(submitted.id(), agent);
        assertThatThrownBy(() -> service.decide(submitted.id(), new DecisionRequest("VALIDER", null), agent))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("Vérifiez d'abord chaque pièce");
        assertThat(enrollments.findById(submitted.id()).orElseThrow().getStatus())
                .isEqualTo(EnrollmentStatus.EN_COURS_VERIFICATION);
    }

    @Test
    void refusedDocumentMakesTheActiveRequestIncompleteAndAcceptingItAgainRestoresIt() {
        EnrollmentResponse submitted = service.submit(request(), student);
        service.takeForReview(submitted.id(), agent);

        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local", java.util.List.of("BACCALAUREAT"), false));
        service.documentReviewed(new DocumentReviewedEvent(studentId, "BACCALAUREAT", "NON_CONFORME", "Document illisible", agentId));
        assertThat(enrollments.findById(submitted.id()).orElseThrow().getStatus()).isEqualTo(EnrollmentStatus.INCOMPLET);
        assertThat(history.findByEnrollmentIdOrderByCreatedAtAsc(submitted.id()).getLast().getComment())
                .isEqualTo("Pièce refusée : diplôme du baccalauréat — motif : Document illisible");

        // L'agent se ravise : la pièce est acceptée, plus rien ne manque.
        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local", java.util.List.of(), true));
        service.documentReviewed(new DocumentReviewedEvent(studentId, "BACCALAUREAT", "CONFORME", null, agentId));
        Enrollment restored = enrollments.findById(submitted.id()).orElseThrow();
        assertThat(restored.getStatus()).isEqualTo(EnrollmentStatus.SOUMIS);
        assertThat(restored.getResubmittedAt()).isNull();
    }

    @Test
    void paymentContextAndConfirmedPaymentAreSharedWithPayments() {
        EnrollmentResponse submitted = service.submit(request(), student);
        PaymentContext context = service.paymentContext(submitted.id());
        assertThat(context.studentUserId()).isEqualTo(studentId);
        assertThat(context.status()).isEqualTo("SOUMIS");
        assertThat(context.tuitionFee()).isPositive();
        assertThatThrownBy(() -> service.paymentContext(UUID.randomUUID()))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus().value()).isEqualTo(404));

        service.paymentConfirmed(new PaymentConfirmedEvent(submitted.id(), "PAY-2026-00042"));
        service.paymentConfirmed(new PaymentConfirmedEvent(submitted.id(), "PAY-2026-00042"));
        Enrollment paid = enrollments.findById(submitted.id()).orElseThrow();
        assertThat(paid.getPaymentRef()).isEqualTo("PAY-2026-00042");
        assertThat(paid.getStatus()).isEqualTo(EnrollmentStatus.SOUMIS);
        // Tracé une seule fois, statut inchangé, visible par l'étudiant.
        assertThat(service.history(submitted.id(), student))
                .filteredOn(h -> "PAYMENT".equals(h.kind()))
                .singleElement()
                .satisfies(h -> assertThat(h.comment()).contains("PAY-2026-00042"));
        // Demande inconnue : sans effet.
        service.paymentConfirmed(new PaymentConfirmedEvent(UUID.randomUUID(), "PAY-2026-00043"));
    }

    @Test
    void documentReviewWithoutActiveRequestChangesNothing() {
        service.documentReviewed(new DocumentReviewedEvent(studentId, "CNI", "NON_CONFORME", "Photo floue", agentId));
        assertThat(enrollments.count()).isZero();
    }

    @Test
    void completedIncompleteDossierReturnsToSubmitted() {
        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local", java.util.List.of("CNI"), false));
        EnrollmentResponse incomplete = service.submit(request(), student);
        assertThat(incomplete.status()).isEqualTo(EnrollmentStatus.INCOMPLET);

        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local", java.util.List.of(), true));
        EnrollmentResponse resubmitted = service.resubmit(incomplete.id(), student);
        assertThat(resubmitted.status()).isEqualTo(EnrollmentStatus.SOUMIS);
        assertThat(incomplete.resubmittedAt()).isNull();
        assertThat(resubmitted.resubmittedAt()).isNotNull();
    }

    @Test
    void rejectionAfterConfirmedPaymentKeepsPaymentReferenceAndRaisesFinanceAlert() {
        EnrollmentResponse submitted = service.submit(request(), student);
        service.takeForReview(submitted.id(), agent);
        EnrollmentResponse rejected = service.decide(submitted.id(), new DecisionRequest("REJETER", "Document falsifié"), agent);
        assertThat(rejected.status()).isEqualTo(EnrollmentStatus.REJETE);
        assertThat(rejected.paymentRef()).isEqualTo("PAY-TEST-001");
        verify(payments).flagRejectedEnrollment(eq(submitted.id()), nullable(String.class));
        assertThat(paymentAlerts.count()).isEqualTo(1);
    }


    @Test
    void unconfirmedPaymentCannotValidateEnrollment() {
        EnrollmentResponse submitted = service.submit(request(), student);
        service.takeForReview(submitted.id(), agent);
        when(payments.getPaymentByEnrollment(eq(submitted.id()), nullable(String.class)))
                .thenReturn(new PaymentInfo("PAY-TEST-001", "EN_ATTENTE"));

        assertThatThrownBy(() -> service.decide(submitted.id(), new DecisionRequest("VALIDER", null), agent))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("CONFIRME");
        assertThat(enrollments.findById(submitted.id()).orElseThrow().getStatus())
                .isEqualTo(EnrollmentStatus.EN_COURS_VERIFICATION);
    }

    @Test
    void rejectionRequiresAReason() {
        EnrollmentResponse submitted = service.submit(request(), student);
        service.takeForReview(submitted.id(), agent);

        assertThatThrownBy(() -> service.decide(submitted.id(), new DecisionRequest("REJETER", "  "), agent))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("motif obligatoire");
        assertThat(enrollments.findById(submitted.id()).orElseThrow().getStatus())
                .isEqualTo(EnrollmentStatus.EN_COURS_VERIFICATION);
    }

    @Test
    void studentCannotReadAnotherStudentsEnrollment() {
        EnrollmentResponse submitted = service.submit(request(), student);
        AppPrincipal anotherStudent = new AppPrincipal(
                UUID.fromString("00000000-0000-4000-8000-000000000003"),
                "other@test.local", Set.of("ROLE_STUDENT"));

        assertThatThrownBy(() -> service.getById(submitted.id(), anotherStudent))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("propre dossier");
    }


    @Test
    void paymentOutageDoesNotBlockRejectionAndQueuesFinancialCheck() {
        EnrollmentResponse submitted = service.submit(request(), student);
        service.takeForReview(submitted.id(), agent);
        when(payments.getPaymentByEnrollment(eq(submitted.id()), nullable(String.class)))
                .thenThrow(ApiException.unavailable("payment service down"));

        EnrollmentResponse rejected = service.decide(submitted.id(), new DecisionRequest("REJETER", "Dossier invalide"), agent);

        assertThat(rejected.status()).isEqualTo(EnrollmentStatus.REJETE);
        assertThat(enrollments.findById(submitted.id()).orElseThrow().getStatus()).isEqualTo(EnrollmentStatus.REJETE);
        assertThat(history.findByEnrollmentIdOrderByCreatedAtAsc(submitted.id()))
                .anySatisfy(item -> assertThat(item.getComment()).contains("paiement non vérifié"));
        assertThat(paymentAlerts.count()).isEqualTo(1);
    }

    @Test
    void agentQueueIsOldestFirstSearchableAndCounted() {
        EnrollmentResponse first = service.submit(request(), student);
        service.takeForReview(first.id(), agent);
        service.decide(first.id(), new DecisionRequest("REJETER", "Diplôme non admis"), agent);
        EnrollmentResponse second = service.submit(request(), student);
        org.springframework.data.domain.Pageable page = org.springframework.data.domain.PageRequest.of(0, 20);

        assertThat(service.list(null, null, null, false, page, agent).getContent())
                .extracting(EnrollmentResponse::id).containsExactly(first.id(), second.id());
        assertThat(service.list(null, null, null, true, page, agent).getContent())
                .extracting(EnrollmentResponse::id).containsExactly(second.id(), first.id());
        assertThat(service.list(EnrollmentStatus.SOUMIS, "2026-2027", "abc123", false, page, agent).getContent())
                .extracting(EnrollmentResponse::id).containsExactly(second.id());
        assertThat(service.list(null, null, "licence 3", false, page, agent).getTotalElements()).isEqualTo(2);
        assertThat(service.list(null, null, "100%_", false, page, agent).getTotalElements()).isZero();
        assertThat(service.list(null, "2025-2026", null, false, page, agent).getTotalElements()).isZero();

        var counts = service.stats(agent).counts();
        assertThat(counts.get(EnrollmentStatus.SOUMIS)).isEqualTo(1L);
        assertThat(counts.get(EnrollmentStatus.REJETE)).isEqualTo(1L);
        assertThat(counts.get(EnrollmentStatus.VALIDE)).isZero();
        assertThatThrownBy(() -> service.stats(student)).isInstanceOf(ApiException.class);
    }

    @Test
    void agentMessageIsKeptInHistoryWithoutChangingTheStatus() {
        EnrollmentResponse submitted = service.submit(request(), student);

        EnrollmentHistoryResponse sent = service.sendMessage(submitted.id(),
                new StudentMessageRequest("  Merci de passer au bureau B12 avec l'original de votre diplôme.  "), agent);

        assertThat(sent.kind()).isEqualTo("MESSAGE");
        assertThat(sent.comment()).isEqualTo("Merci de passer au bureau B12 avec l'original de votre diplôme.");
        assertThat(sent.fromStatus()).isEqualTo("SOUMIS");
        assertThat(sent.toStatus()).isEqualTo("SOUMIS");
        assertThat(sent.actorUserId()).isEqualTo(agentId);
        assertThat(service.getById(submitted.id(), student).status()).isEqualTo(EnrollmentStatus.SOUMIS);
        assertThat(service.history(submitted.id(), student))
                .extracting(EnrollmentHistoryResponse::kind).containsExactly("TRANSITION", "MESSAGE");
        assertThatThrownBy(() -> service.sendMessage(submitted.id(), new StudentMessageRequest("Bonjour"), student))
                .isInstanceOf(ApiException.class);
    }

    @Test
    void closedFormationIsHiddenAndRefusedAndIncompleteDossiersAreWarned3DaysBefore() {
        java.time.LocalDate today = java.time.LocalDate.now(java.time.ZoneId.of("Africa/Douala"));
        Formation formation = formations.findById(formationId).orElseThrow();
        formation.setClosesOn(today.plusDays(2));
        formations.save(formation);
        assertThat(service.formations(student)).filteredOn(f -> f.id().equals(formationId))
                .extracting(FormationResponse::closesOn).containsExactly(today.plusDays(2));

        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local",
                        java.util.List.of("CNI"), false));
        EnrollmentResponse submitted = service.submit(request(), student);
        assertThat(submitted.status()).isEqualTo(EnrollmentStatus.INCOMPLET);

        java.time.Instant now = java.time.Instant.now();
        assertThat(reminders.run(now).closingReminders()).isEqualTo(1);
        assertThat(reminders.run(now).closingReminders()).isZero();
        org.mockito.ArgumentCaptor<String> message = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(notifications).notifyStudent(eq(studentId), eq("student@test.local"), eq("ENROLLMENT_REMINDER"),
                eq("Clôture des inscriptions dans 2 jours"), message.capture(), anyString());
        assertThat(message.getValue()).contains("ferment dans 2 jours").contains("encore incomplet");

        // Date limite passée : la formation n'est plus proposée et une nouvelle demande est refusée.
        formation.setClosesOn(today.minusDays(1));
        formations.save(formation);
        assertThat(service.formations(student)).extracting(FormationResponse::id).doesNotContain(formationId);
        history.deleteAll();
        enrollments.deleteAll();
        assertThatThrownBy(() -> service.submit(request(), student))
                .isInstanceOf(ApiException.class).hasMessageContaining("sont closes depuis le");
    }

    @Test
    void incompleteDossierIsRemindedAfter3Then7DaysOnlyOnceEach() {
        when(students.getDossierSummary(eq(studentId), nullable(String.class))).thenReturn(
                new DossierSummary(UUID.randomUUID(), studentId, "ETU-2026-ABC12345", "Amina MANGA", "student@test.local",
                        java.util.List.of("CNI"), false));
        EnrollmentResponse submitted = service.submit(request(), student);
        assertThat(submitted.status()).isEqualTo(EnrollmentStatus.INCOMPLET);
        java.time.Instant start = submitted.statusChangedAt();

        assertThat(reminders.run(start.plus(java.time.Duration.ofDays(2))).studentReminders()).isZero();
        assertThat(reminders.run(start.plus(java.time.Duration.ofDays(3).plusHours(1))).studentReminders()).isEqualTo(1);
        assertThat(reminders.run(start.plus(java.time.Duration.ofDays(4))).studentReminders()).isZero();
        assertThat(reminders.run(start.plus(java.time.Duration.ofDays(7).plusHours(1))).studentReminders()).isEqualTo(1);
        assertThat(reminders.run(start.plus(java.time.Duration.ofDays(9))).studentReminders()).isZero();

        org.mockito.ArgumentCaptor<String> message = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(notifications, times(2)).notifyStudent(eq(studentId), eq("student@test.local"), eq("ENROLLMENT_REMINDER"),
                eq("Rappel : votre dossier est incomplet"), message.capture(), anyString());
        assertThat(message.getAllValues().get(0)).contains("incomplet depuis 3 jours").contains("TEST-L3");
        assertThat(message.getAllValues().get(1)).contains("incomplet depuis 7 jours");
    }

    @Test
    void agentDigestCountsRequestsWaitingMoreThan3Days() {
        EnrollmentResponse submitted = service.submit(request(), student);
        java.time.Instant start = submitted.statusChangedAt();

        assertThat(reminders.run(start.plus(java.time.Duration.ofDays(1))).waitingForAgent()).isZero();
        assertThat(reminders.run(start.plus(java.time.Duration.ofDays(4))).waitingForAgent()).isEqualTo(1);
        org.mockito.ArgumentCaptor<String> message = org.mockito.ArgumentCaptor.forClass(String.class);
        verify(notifications).notifyStudent(eq(agentId), eq("agent@test.local"), eq("AGENT_DIGEST"),
                eq("Demandes d'inscription en attente"), message.capture(), anyString());
        assertThat(message.getValue())
                .startsWith("1 demande attend une action depuis plus de 3 jours : 1 à prendre en charge.")
                .contains("La plus ancienne : ETU-2026-ABC12345");
        // Une demande décidée n'est plus « en attente ».
        service.takeForReview(submitted.id(), agent);
        service.decide(submitted.id(), new DecisionRequest("REJETER", "Formation complète"), agent);
        assertThat(reminders.run(java.time.Instant.now().plus(java.time.Duration.ofDays(10))).waitingForAgent()).isZero();
    }

    @Test
    void studentRepliesToTheAgentAndTheQueueShowsItUntilTheAgentActs() {
        EnrollmentResponse submitted = service.submit(request(), student);
        assertThatThrownBy(() -> service.reply(submitted.id(), new StudentMessageRequest("Bonjour"), student))
                .isInstanceOf(ApiException.class).hasMessageContaining("dès que le service");

        service.sendMessage(submitted.id(), new StudentMessageRequest("Passez au bureau B12."), agent);
        EnrollmentHistoryResponse reply = service.reply(submitted.id(),
                new StudentMessageRequest("  Je passe demain matin.  "), student);

        assertThat(reply.kind()).isEqualTo("REPLY");
        assertThat(reply.comment()).isEqualTo("Je passe demain matin.");
        assertThat(reply.actorUserId()).isEqualTo(studentId);
        EnrollmentResponse afterReply = service.getById(submitted.id(), agent);
        assertThat(afterReply.studentRepliedAt()).isNotNull();
        // La réponse ne change pas la date d'entrée dans le statut (utilisée par « Mon dossier » et les relances).
        assertThat(afterReply.statusChangedAt()).isEqualTo(submitted.statusChangedAt());
        assertThat(service.history(submitted.id(), student)).extracting(EnrollmentHistoryResponse::kind)
                .containsExactly("TRANSITION", "MESSAGE", "REPLY");
        assertThatThrownBy(() -> service.reply(submitted.id(), new StudentMessageRequest("Bonjour"), agent))
                .isInstanceOf(ApiException.class);
        AppPrincipal intruder = new AppPrincipal(UUID.randomUUID(), "x@test.local", Set.of("ROLE_STUDENT"));
        assertThatThrownBy(() -> service.reply(submitted.id(), new StudentMessageRequest("Bonjour"), intruder))
                .isInstanceOf(ApiException.class).hasMessageContaining("ne vous appartient pas");

        // L'agent prend la demande : la réponse n'est plus signalée comme à lire.
        EnrollmentResponse taken = service.takeForReview(submitted.id(), agent);
        assertThat(taken.studentRepliedAt()).isNull();
        assertThat(taken.statusChangedAt()).isAfter(submitted.statusChangedAt());
    }

    @Test
    void takingARequestRecordsTheReviewerAndTellsOtherAgentsWhoHasIt() {
        EnrollmentResponse submitted = service.submit(request(), student);
        AppPrincipal paul = new AppPrincipal(agentId, "agent@test.local", Set.of("ROLE_INSCRIPTION_AGENT"), "Paul NDONGO");
        AppPrincipal other = new AppPrincipal(UUID.randomUUID(), "autre@test.local", Set.of("ROLE_INSCRIPTION_AGENT"), "Marie EKO");

        EnrollmentResponse taken = service.takeForReview(submitted.id(), paul);

        assertThat(taken.reviewerId()).isEqualTo(agentId);
        assertThat(taken.reviewerName()).isEqualTo("Paul NDONGO");
        assertThat(taken.takenAt()).isNotNull();
        assertThat(service.list(EnrollmentStatus.EN_COURS_VERIFICATION, null, null, false,
                org.springframework.data.domain.PageRequest.of(0, 20), other).getContent())
                .extracting(EnrollmentResponse::reviewerName).containsExactly("Paul NDONGO");
        assertThatThrownBy(() -> service.takeForReview(submitted.id(), other))
                .isInstanceOf(ApiException.class).hasMessageContaining("déjà prise en charge par Paul NDONGO");
        assertThat(service.history(submitted.id(), agent)).extracting(EnrollmentHistoryResponse::comment)
                .contains("Dossier pris en charge par Paul NDONGO.");
    }

    private EnrollmentSubmitRequest request() {
        return new EnrollmentSubmitRequest(formationId, "2026-2027", EnrollmentType.INSCRIPTION);
    }
}
