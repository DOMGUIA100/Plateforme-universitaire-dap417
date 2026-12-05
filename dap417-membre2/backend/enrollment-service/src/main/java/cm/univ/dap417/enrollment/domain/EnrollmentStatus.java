package cm.univ.dap417.enrollment.domain;

import java.util.Set;

public enum EnrollmentStatus {
    SOUMIS, EN_COURS_VERIFICATION, INCOMPLET, A_VERIFIER, VALIDE, REJETE;
    public boolean isFinal(){return this==VALIDE || this==REJETE;}
    public boolean canTransitionTo(EnrollmentStatus target){
        if(isFinal() || target==this) return false;
        return switch(this){
            case SOUMIS -> Set.of(EN_COURS_VERIFICATION,INCOMPLET,A_VERIFIER,VALIDE,REJETE).contains(target);
            case EN_COURS_VERIFICATION -> Set.of(INCOMPLET,A_VERIFIER,VALIDE,REJETE).contains(target);
            case INCOMPLET -> Set.of(SOUMIS,REJETE).contains(target);
            case A_VERIFIER -> Set.of(VALIDE,REJETE,INCOMPLET).contains(target);
            case VALIDE, REJETE -> false;
        };
    }
}
