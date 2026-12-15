package cm.univ.dap417.notification.repository;

import cm.univ.dap417.notification.domain.EmailPreference;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface EmailPreferenceRepository extends JpaRepository<EmailPreference, UUID> { }
