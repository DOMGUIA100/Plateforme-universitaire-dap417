package cm.univ.dap417.auth.user;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.UUID;

public interface RoleChangeRepository extends JpaRepository<RoleChange, UUID> {
    List<RoleChange> findByUserIdOrderByChangedAtDesc(UUID userId);
}
