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
    }

    private StudentDocument doc(DocumentType type, ComplianceStatus status) {
        StudentDocument d = new StudentDocument();
        d.setDocType(type);
        d.setComplianceStatus(status);
        return d;
    }
}
