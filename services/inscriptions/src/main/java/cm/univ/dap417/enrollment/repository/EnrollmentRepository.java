package cm.univ.dap417.enrollment.repository;
import cm.univ.dap417.enrollment.domain.*; import org.springframework.data.domain.Page; import org.springframework.data.domain.Pageable; import org.springframework.data.jpa.repository.JpaRepository; import org.springframework.data.jpa.repository.JpaSpecificationExecutor; import org.springframework.data.jpa.repository.Query;
import java.util.UUID;
public interface EnrollmentRepository extends JpaRepository<Enrollment,UUID>, JpaSpecificationExecutor<Enrollment>{
 boolean existsByStudentUserIdAndAcademicYearAndStatusNot(UUID studentUserId,String academicYear,EnrollmentStatus excludedStatus);
 Page<Enrollment> findByStudentUserIdOrderByCreatedAtDesc(UUID studentUserId,Pageable pageable);
 /** Nombre de demandes par statut : lignes [EnrollmentStatus, Long]. */
 @Query("select e.status, count(e) from Enrollment e group by e.status")
 java.util.List<Object[]> countByStatus();
 java.util.Optional<Enrollment> findFirstByStudentUserIdAndStatusNotInOrderByCreatedAtDesc(UUID studentUserId,java.util.Collection<EnrollmentStatus> finalStatuses);
    /** Amélioration 22 : dossiers d'un statut dont la formation ferme entre deux dates, pas encore relancés. */
    java.util.List<Enrollment> findByStatusAndClosingReminderSentFalseAndFormationClosesOnBetween(
            EnrollmentStatus status, java.time.LocalDate from, java.time.LocalDate to);
    /** Amélioration 21 : demandes entrées dans un statut avant une date (relances, récapitulatif de l'agent). */
    java.util.List<Enrollment> findByStatusInAndStatusChangedAtBeforeOrderByStatusChangedAtAsc(
            java.util.Collection<EnrollmentStatus> statuses, java.time.Instant before);
}
