package cm.univ.dap417.enrollment.repository;

import cm.univ.dap417.enrollment.domain.Enrollment;
import cm.univ.dap417.enrollment.domain.EnrollmentStatus;
import org.springframework.data.jpa.domain.Specification;

import java.util.Locale;

/** Filtres de la file des demandes (agent) : statut, année, recherche libre. */
public final class EnrollmentSpecifications {

    private EnrollmentSpecifications() {
    }

    public static Specification<Enrollment> hasStatus(EnrollmentStatus status) {
        return (root, query, cb) -> status == null ? null : cb.equal(root.get("status"), status);
    }

    public static Specification<Enrollment> inAcademicYear(String academicYear) {
        return (root, query, cb) -> academicYear == null || academicYear.isBlank()
                ? null : cb.equal(root.get("academicYear"), academicYear.trim());
    }

    /** Recherche sans casse dans le matricule, le code et l'intitulé de la formation. */
    public static Specification<Enrollment> matches(String q) {
        return (root, query, cb) -> {
            if (q == null || q.isBlank()) {
                return null;
            }
            String pattern = "%" + q.trim().toLowerCase(Locale.ROOT)
                    .replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_") + "%";
            var formation = root.join("formation");
            return cb.or(
                    cb.like(cb.lower(root.get("matricule")), pattern, '\\'),
                    cb.like(cb.lower(formation.get("code")), pattern, '\\'),
                    cb.like(cb.lower(formation.get("title")), pattern, '\\'));
        };
    }
}
