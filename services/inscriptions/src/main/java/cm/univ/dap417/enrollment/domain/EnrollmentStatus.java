package cm.univ.dap417.enrollment.domain;

import java.util.Set;

public enum EnrollmentStatus {
    SOUMIS, EN_COURS_VERIFICATION, INCOMPLET, A_VERIFIER, VALIDE, REJETE;

    public boolean isFinal() {
        return this == VALIDE || this == REJETE;
    }

    public boolean canTransitionTo(EnrollmentStatus target) {
        if (target == null || isFinal() || target == this) return false;
        return switch (this) {
            case SOUMIS -> Set.of(EN_COURS_VERIFICATION, INCOMPLET, REJETE).contains(target);
            case EN_COURS_VERIFICATION -> Set.of(INCOMPLET, VALIDE, REJETE).contains(target);
            // Après dépôt des pièces manquantes, le contrat prévoit un retour à SOUMIS.
            // Le dossier doit ensuite être repris en charge par un agent.
            case INCOMPLET -> Set.of(SOUMIS).contains(target);
            // A_VERIFIER est conservé pour relire les anciennes données, mais le flux
            // courant laisse l'état courant inchangé en cas de panne de Paiements.
            case A_VERIFIER -> Set.of(EN_COURS_VERIFICATION, INCOMPLET, VALIDE, REJETE).contains(target);
            case VALIDE, REJETE -> false;
        };
    }
}
