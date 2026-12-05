package cm.univ.dap417.student.repository;
import cm.univ.dap417.student.domain.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.UUID;
public interface AuditLogRepository extends JpaRepository<AuditLog,UUID> {}
