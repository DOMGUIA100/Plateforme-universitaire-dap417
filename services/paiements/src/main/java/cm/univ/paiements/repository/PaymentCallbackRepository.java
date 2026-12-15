
package cm.univ.paiements.repository;

import cm.univ.paiements.entity.PaymentCallback;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface PaymentCallbackRepository
        extends JpaRepository<PaymentCallback, Long> {

    List<PaymentCallback> findByPaymentRefOrderByReceivedAtDesc(
            String paymentRef
    );
}
