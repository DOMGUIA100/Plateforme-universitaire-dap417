package cm.univ.dap417.enrollment.repository;

import cm.univ.dap417.enrollment.domain.PaymentAlertOutbox;
import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

public interface PaymentAlertOutboxRepository extends JpaRepository<PaymentAlertOutbox, UUID> {
    List<PaymentAlertOutbox> findTop50ByStatusAndNextAttemptAtLessThanEqualOrderByCreatedAtAsc(String status, Instant now);
}
