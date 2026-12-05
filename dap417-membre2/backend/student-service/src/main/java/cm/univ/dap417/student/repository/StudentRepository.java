package cm.univ.dap417.student.repository;
import cm.univ.dap417.student.domain.Student;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional; import java.util.UUID;
public interface StudentRepository extends JpaRepository<Student,UUID> {
    Optional<Student> findByUserId(UUID userId);
    boolean existsByUserId(UUID userId);
}
