package cm.univ.paiements.dto;

import java.util.UUID;

/** Ce que le service Inscriptions dit d'une demande avant son paiement : propriétaire, statut et frais dus. */
public record EnrollmentPaymentContext(UUID enrollmentId, UUID studentUserId, String status, long tuitionFee,
                                       String formationTitle, String academicYear) {
    /** Demande close : plus aucun paiement accepté. */
    public boolean isClosed() {
        return "VALIDE".equals(status) || "REJETE".equals(status);
    }
}
