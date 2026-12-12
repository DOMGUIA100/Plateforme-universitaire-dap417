package cm.univ.dap417.student.service;

import cm.univ.dap417.student.domain.ComplianceStatus;
import cm.univ.dap417.student.domain.DocumentType;
import cm.univ.dap417.student.domain.StudentDocument;

import java.util.ArrayList;
import java.util.Collections;
import java.util.EnumMap;
import java.util.List;
import java.util.Map;
import java.util.Set;

/**
 * RG2 : les 4 pièces obligatoires. Seule la dernière pièce déposée de chaque type compte.
 * Une pièce EN_ATTENTE est fournie (la demande peut être soumise) mais pas encore conforme
 * (la demande ne peut pas être validée tant que l'agent ne l'a pas vérifiée).
 */
public final class DocumentCompliance {
    public static final Set<DocumentType> REQUIRED = Set.of(DocumentType.CNI, DocumentType.BACCALAUREAT,
            DocumentType.RELEVE_NOTES, DocumentType.PHOTO);

    private DocumentCompliance() {}

    /** Libellé lisible d'un type de pièce, pour les messages adressés à l'étudiant. */
    public static String label(DocumentType type) {
        return switch (type) {
            case CNI -> "carte nationale d'identité";
            case BACCALAUREAT -> "diplôme du baccalauréat";
            case RELEVE_NOTES -> "relevé de notes";
            case PHOTO -> "photo d'identité";
        };
    }

    /** Pièces absentes ou refusées (NON_CONFORME). La liste fournie doit être triée du plus récent au plus ancien. */
    public static List<String> missingTypes(List<StudentDocument> newestFirstDocuments) {
        Map<DocumentType, ComplianceStatus> latest = latestStatus(newestFirstDocuments);
        List<String> missing = new ArrayList<>();
        for (DocumentType type : REQUIRED) {
            ComplianceStatus status = latest.get(type);
            if (status == null || status == ComplianceStatus.NON_CONFORME) missing.add(type.name());
        }
        Collections.sort(missing);
        return missing;
    }

    /** Vrai si la dernière pièce de chaque type obligatoire a été vérifiée CONFORME. */
    public static boolean allCompliant(List<StudentDocument> newestFirstDocuments) {
        Map<DocumentType, ComplianceStatus> latest = latestStatus(newestFirstDocuments);
        return REQUIRED.stream().allMatch(type -> latest.get(type) == ComplianceStatus.CONFORME);
    }

    private static Map<DocumentType, ComplianceStatus> latestStatus(List<StudentDocument> newestFirstDocuments) {
        Map<DocumentType, ComplianceStatus> latest = new EnumMap<>(DocumentType.class);
        for (StudentDocument document : newestFirstDocuments) {
            latest.putIfAbsent(document.getDocType(), document.getComplianceStatus());
        }
        return latest;
    }
}
