package cm.univ.dap417.enrollment.repository;
import cm.univ.dap417.enrollment.domain.EnrollmentHistory; import org.springframework.data.jpa.repository.JpaRepository; import java.util.List; import java.util.UUID;
public interface EnrollmentHistoryRepository extends JpaRepository<EnrollmentHistory,UUID>{
 List<EnrollmentHistory> findByEnrollmentIdOrderByCreatedAtAsc(UUID enrollmentId);
 boolean existsByEnrollmentIdAndKind(UUID enrollmentId, String kind);
}
