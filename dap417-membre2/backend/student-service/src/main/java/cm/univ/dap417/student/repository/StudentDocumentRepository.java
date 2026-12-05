package cm.univ.dap417.student.repository;
import cm.univ.dap417.student.domain.StudentDocument;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List; import java.util.Optional; import java.util.UUID;
public interface StudentDocumentRepository extends JpaRepository<StudentDocument,UUID> {
    List<StudentDocument> findByStudent_UserIdOrderByUploadedAtDesc(UUID userId);
    Optional<StudentDocument> findByIdAndStudent_UserId(UUID id, UUID userId);
}
