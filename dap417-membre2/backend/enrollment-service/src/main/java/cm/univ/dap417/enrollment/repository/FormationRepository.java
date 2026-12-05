package cm.univ.dap417.enrollment.repository;
import cm.univ.dap417.enrollment.domain.Formation; import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List; import java.util.UUID;
public interface FormationRepository extends JpaRepository<Formation,UUID>{List<Formation> findByActiveTrueOrderByCodeAsc();}
