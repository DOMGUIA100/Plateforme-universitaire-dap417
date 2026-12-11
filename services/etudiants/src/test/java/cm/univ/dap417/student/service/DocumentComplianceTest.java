package cm.univ.dap417.student.service;

import cm.univ.dap417.student.domain.*;
import org.junit.jupiter.api.Test;
import java.util.List;
import static org.assertj.core.api.Assertions.assertThat;

class DocumentComplianceTest {
    @Test void allFourRequiredDocumentsMustBeConforming() {
        assertThat(DocumentCompliance.missingTypes(List.of()))
                .containsExactly("BACCALAUREAT", "CNI", "PHOTO", "RELEVE_NOTES");
    }

    @Test void latestUploadForEachTypeIsUsed() {
        StudentDocument newest = doc(DocumentType.CNI, ComplianceStatus.NON_CONFORME);
        StudentDocument older = doc(DocumentType.CNI, ComplianceStatus.CONFORME);
        assertThat(DocumentCompliance.missingTypes(List.of(newest, older))).contains("CNI");
        assertThat(DocumentCompliance.allCompliant(List.of(newest, older))).isFalse();
    }

    @Test void pendingDocumentsAreProvidedButNotYetCompliant() {
        List<StudentDocument> pending = List.of(
                doc(DocumentType.CNI, ComplianceStatus.EN_ATTENTE),
                doc(DocumentType.BACCALAUREAT, ComplianceStatus.EN_ATTENTE),
                doc(DocumentType.RELEVE_NOTES, ComplianceStatus.CONFORME),
                doc(DocumentType.PHOTO, ComplianceStatus.EN_ATTENTE));
        assertThat(DocumentCompliance.missingTypes(pending)).isEmpty();
        assertThat(DocumentCompliance.allCompliant(pending)).isFalse();
    }

    @Test void allFourConformingDocumentsAreCompliant() {
        List<StudentDocument> verified = DocumentCompliance.REQUIRED.stream()
                .map(type -> doc(type, ComplianceStatus.CONFORME)).toList();
        assertThat(DocumentCompliance.missingTypes(verified)).isEmpty();
        assertThat(DocumentCompliance.allCompliant(verified)).isTrue();
    }

    private StudentDocument doc(DocumentType type, ComplianceStatus status) {
        StudentDocument d = new StudentDocument();
        d.setDocType(type);
        d.setComplianceStatus(status);
        return d;
    }
}
