package cm.univ.dap417.student.service;

import cm.univ.dap417.student.common.ApiException;
import cm.univ.dap417.student.common.AppPrincipal;
import cm.univ.dap417.student.domain.*;
import cm.univ.dap417.student.dto.ReviewRequest;
import cm.univ.dap417.student.repository.AuditLogRepository;
import cm.univ.dap417.student.repository.StudentDocumentRepository;
import cm.univ.dap417.student.repository.StudentRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.http.HttpStatus;

import java.util.Optional;
import java.util.Set;
import java.util.UUID;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.*;

class StudentServiceTest {
    private StudentRepository students;
    private StudentDocumentRepository documents;
    private AuditLogRepository audits;
    private DocumentStorageService storage;
    private ApplicationEventPublisher events;
    private StudentService service;

    @BeforeEach
    void setUp() {
        students = mock(StudentRepository.class);
        documents = mock(StudentDocumentRepository.class);
        audits = mock(AuditLogRepository.class);
        storage = mock(DocumentStorageService.class);
        events = mock(ApplicationEventPublisher.class);
        service = new StudentService(students, documents, audits, storage, events,
                "dev-internal-token-change-me-32chars");
    }


    @Test
    void searchFindsStudentsByMatriculeOrNameForStaffOnly() {
        Student amina = new Student();
        amina.setUserId(UUID.randomUUID());
        amina.setMatricule("ETU-2026-AB12C345");
        amina.setFirstName("Amina");
        amina.setLastName("MANGA");
        amina.setEmail("amina@univ.test");
        when(students.search(eq("%ab12%"), any())).thenReturn(java.util.List.of(amina));
        AppPrincipal academic = new AppPrincipal(UUID.randomUUID(), "scolarite@univ.test", Set.of("ROLE_ACADEMIC_AGENT"));

        var found = service.search("  AB12 ", academic);
        assertThat(found).singleElement().satisfies(s -> {
            assertThat(s.fullName()).isEqualTo("Amina MANGA");
            assertThat(s.matricule()).isEqualTo("ETU-2026-AB12C345");
        });

        // Les jokers SQL saisis sont cherchés tels quels, jamais interprétés.
        service.search("50%_x", academic);
        verify(students).search(eq("%50\\%\\_x%"), any());

        assertThatThrownBy(() -> service.search("a", academic))
                .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.UNPROCESSABLE_ENTITY));
        AppPrincipal student = new AppPrincipal(UUID.randomUUID(), "x@univ.test", Set.of("ROLE_STUDENT"));
        AppPrincipal finance = new AppPrincipal(UUID.randomUUID(), "f@univ.test", Set.of("ROLE_FINANCE_AGENT"));
        for (AppPrincipal refused : java.util.List.of(student, finance)) {
            assertThatThrownBy(() -> service.search("amina", refused))
                    .isInstanceOfSatisfying(ApiException.class, e -> assertThat(e.getStatus()).isEqualTo(HttpStatus.FORBIDDEN));
        }
    }

    @Test
    void createsStudentProfileAndGeneratesMatriculeOnServer() {
        UUID userId = UUID.randomUUID();
        when(students.existsByUserId(userId)).thenReturn(false);
        when(students.save(any(Student.class))).thenAnswer(invocation -> invocation.getArgument(0));
        AppPrincipal principal = new AppPrincipal(userId, "amina@example.test", Set.of("ROLE_STUDENT"));

        var profile = service.createProfile(
                new cm.univ.dap417.student.dto.ProfileRequest("Amina", "MANGA", null, "+237670000000", "Douala"),
                principal);

        assertThat(profile.userId()).isEqualTo(userId);
        assertThat(profile.matricule()).startsWith("ETU-");
        verify(audits).save(any(AuditLog.class));
    }

    @Test
    void uploadsDocumentMetadataAndRemovesFileWhenDatabaseSaveFails() throws Exception {
        UUID userId = UUID.randomUUID();
        Student student = new Student();
        student.setUserId(userId);
        student.setFirstName("Amina");
        student.setLastName("MANGA");
        org.springframework.test.util.ReflectionTestUtils.setField(student, "id", UUID.randomUUID());
        when(students.findByUserId(userId)).thenReturn(Optional.of(student));
        org.springframework.web.multipart.MultipartFile file =
                new org.springframework.mock.web.MockMultipartFile("file", "cni.pdf", "application/pdf",
                        "%PDF-1.7 demo".getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        when(storage.store(eq(student.getId()), any())).thenReturn(
                new DocumentStorageService.StoredFile("cni.pdf", "application/pdf", 13, "/tmp/cni-demo.pdf"));
        when(documents.save(any(StudentDocument.class))).thenThrow(new IllegalStateException("DB indisponible"));
        AppPrincipal principal = new AppPrincipal(userId, "amina@example.test", Set.of("ROLE_STUDENT"));

        assertThatThrownBy(() -> service.upload(DocumentType.CNI, file, principal))
                .isInstanceOf(IllegalStateException.class);
        verify(storage).deleteQuietly("/tmp/cni-demo.pdf");
    }

    @Test
    void studentUpdatesPhoneAndAddressButEmptyValuesAreCleared() {
        UUID userId = UUID.randomUUID();
        Student student = new Student();
        student.setUserId(userId);
        student.setFirstName("Amina");
        student.setLastName("MANGA");
        student.setPhone("+237 690 00 00 00");
        student.setAddress("Douala");
        when(students.findByUserId(userId)).thenReturn(java.util.Optional.of(student));
        when(students.save(any(Student.class))).thenAnswer(invocation -> invocation.getArgument(0));
        AppPrincipal principal = new AppPrincipal(userId, "amina@example.test", Set.of("ROLE_STUDENT"));

        var updated = service.updateContact(new cm.univ.dap417.student.dto.ContactUpdateRequest(" +237 677 11 22 33 ", ""), principal);

        assertThat(updated.phone()).isEqualTo("+237 677 11 22 33");
        assertThat(updated.address()).isNull();
        assertThat(updated.firstName()).isEqualTo("Amina");
        verify(audits).save(any());
    }

    @Test
    void duplicateStudentProfileIsRejectedWithConflict() {
        UUID userId = UUID.randomUUID();
        when(students.existsByUserId(userId)).thenReturn(true);
        AppPrincipal principal = new AppPrincipal(userId, "amina@example.test", Set.of("ROLE_STUDENT"));

        assertThatThrownBy(() -> service.createProfile(
                new cm.univ.dap417.student.dto.ProfileRequest("Amina", "MANGA", null, null, null), principal))
                .isInstanceOf(ApiException.class)
                .satisfies(ex -> assertThat(((ApiException) ex).getStatus()).isEqualTo(HttpStatus.CONFLICT));

        verify(students, never()).save(any(Student.class));
    }

    @Test
    void documentReviewWritesAuditAndPublishesContractEvent() {
        UUID userId = UUID.randomUUID();
        UUID documentId = UUID.randomUUID();
        UUID agentId = UUID.randomUUID();
        Student student = new Student();
        student.setUserId(userId);
        student.setEmail("amina@example.test");
        student.setFirstName("Amina");
        student.setLastName("MANGA");

        StudentDocument document = new StudentDocument();
        document.setStudent(student);
        document.setDocType(DocumentType.CNI);
        document.setOriginalFilename("cni.pdf");
        document.setMimeType("application/pdf");
        document.setSizeBytes(100);
        document.setStoragePath("/tmp/cni.pdf");
        document.setComplianceStatus(ComplianceStatus.EN_ATTENTE);
        when(documents.findById(documentId)).thenReturn(Optional.of(document));
        when(documents.save(any(StudentDocument.class))).thenAnswer(invocation -> invocation.getArgument(0));

        AppPrincipal agent = new AppPrincipal(agentId, "agent@example.test", Set.of("ROLE_INSCRIPTION_AGENT"));
        var response = service.review(documentId, new ReviewRequest(ComplianceStatus.CONFORME, null), agent);

        assertThat(response.complianceStatus()).isEqualTo(ComplianceStatus.CONFORME);
        verify(audits).save(any(AuditLog.class));
        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(events, org.mockito.Mockito.times(2)).publishEvent(eventCaptor.capture());
        StudentNotificationRequested event = (StudentNotificationRequested) eventCaptor.getAllValues().get(0);
        assertThat(event.eventType()).isEqualTo("DOCUMENT_REVIEWED");
        assertThat(event.recipientUserId()).isEqualTo(userId);
        assertThat(event.title()).isEqualTo("Pièce acceptée : carte nationale d'identité");
        DocumentReviewed sync = (DocumentReviewed) eventCaptor.getAllValues().get(1);
        assertThat(sync.studentUserId()).isEqualTo(userId);
        assertThat(sync.status()).isEqualTo("CONFORME");
        assertThat(sync.reviewedBy()).isEqualTo(agentId);
    }

    @Test
    void refusedDocumentTellsTheStudentWhyAndInformsTheEnrollmentService() {
        UUID userId = UUID.randomUUID();
        UUID documentId = UUID.randomUUID();
        Student student = new Student();
        student.setUserId(userId);
        student.setEmail("amina@example.test");
        StudentDocument document = new StudentDocument();
        document.setStudent(student);
        document.setDocType(DocumentType.BACCALAUREAT);
        document.setComplianceStatus(ComplianceStatus.EN_ATTENTE);
        when(documents.findById(documentId)).thenReturn(Optional.of(document));
        when(documents.save(any(StudentDocument.class))).thenAnswer(invocation -> invocation.getArgument(0));
        AppPrincipal agent = new AppPrincipal(UUID.randomUUID(), "agent@example.test", Set.of("ROLE_INSCRIPTION_AGENT"));

        service.review(documentId, new ReviewRequest(ComplianceStatus.NON_CONFORME, "  Document illisible  "), agent);

        ArgumentCaptor<Object> eventCaptor = ArgumentCaptor.forClass(Object.class);
        verify(events, org.mockito.Mockito.times(2)).publishEvent(eventCaptor.capture());
        StudentNotificationRequested notification = (StudentNotificationRequested) eventCaptor.getAllValues().get(0);
        assertThat(notification.title()).isEqualTo("Pièce refusée : diplôme du baccalauréat");
        assertThat(notification.message()).startsWith("Motif : Document illisible.");
        DocumentReviewed sync = (DocumentReviewed) eventCaptor.getAllValues().get(1);
        assertThat(sync.status()).isEqualTo("NON_CONFORME");
        assertThat(sync.reason()).isEqualTo("Document illisible");
    }
}
