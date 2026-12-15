package cm.univ.paiements.repository;

import cm.univ.paiements.domain.FinancialAlert;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.UUID;

public interface FinancialAlertRepository extends JpaRepository<FinancialAlert, UUID> {
    Page<FinancialAlert> findByResolved(boolean resolved, Pageable pageable);

    boolean existsByPaymentIdAndType(UUID paymentId, String type);
}
