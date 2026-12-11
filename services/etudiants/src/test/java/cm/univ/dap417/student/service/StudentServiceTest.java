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
        verify(events).publishEvent(eventCaptor.capture());
        assertThat(eventCaptor.getValue()).isInstanceOf(StudentNotificationRequested.class);
        StudentNotificationRequested event = (StudentNotificationRequested) eventCaptor.getValue();
        assertThat(event.eventType()).isEqualTo("DOCUMENT_REVIEWED");
        assertThat(event.recipientUserId()).isEqualTo(userId);
    }
}
