package cm.univ.dap417.enrollment.repository;
import cm.univ.dap417.enrollment.domain.*; import org.springframework.data.domain.Page; import org.springframework.data.domain.Pageable; import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface EnrollmentRepository extends JpaRepository<Enrollment,UUID>{
 boolean existsByStudentUserIdAndAcademicYearAndStatusNot(UUID studentUserId,String academicYear,EnrollmentStatus excludedStatus);
 Page<Enrollment> findByStudentUserIdOrderByCreatedAtDesc(UUID studentUserId,Pageable pageable);
 Page<Enrollment> findByStatusOrderByCreatedAtDesc(EnrollmentStatus status,Pageable pageable);
 Page<Enrollment> findAllByOrderByCreatedAtDesc(Pageable pageable);
 java.util.Optional<Enrollment> findFirstByStudentUserIdAndStatusNotInOrderByCreatedAtDesc(UUID studentUserId,java.util.Collection<EnrollmentStatus> finalStatuses);
}
