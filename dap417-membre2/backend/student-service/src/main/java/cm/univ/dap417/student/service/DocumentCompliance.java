package cm.univ.dap417.student.service;

import cm.univ.dap417.student.domain.*;
import java.util.*;

public final class DocumentCompliance {
    public static final Set<DocumentType> REQUIRED = Set.of(DocumentType.CNI, DocumentType.BACCALAUREAT,
            DocumentType.RELEVE_NOTES, DocumentType.PHOTO);
    private DocumentCompliance() {}
    /** La liste fournie doit être triée du plus récent au plus ancien. */
    public static List<String> missingTypes(List<StudentDocument> newestFirstDocuments) {
        Map<DocumentType, ComplianceStatus> latest = new EnumMap<>(DocumentType.class);
        for (StudentDocument document : newestFirstDocuments) {
            latest.putIfAbsent(document.getDocType(), document.getComplianceStatus());
        }
        List<String> missing = new ArrayList<>();
        for (DocumentType type : REQUIRED) {
            if (latest.get(type) != ComplianceStatus.CONFORME) missing.add(type.name());
        }
        Collections.sort(missing);
        return missing;
    }
}
