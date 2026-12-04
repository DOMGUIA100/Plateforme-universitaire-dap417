// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Importe JpaRepository qui fournit les opérations CRUD de base (save, findById, findAll, etc.)
import org.springframework.data.jpa.repository.JpaRepository;
// Importe List pour retourner des listes de paiements
import java.util.List;
// Importe Optional pour gérer l'absence éventuelle d'un résultat
import java.util.Optional;

// Déclare le repository JPA pour l'entité Payment avec clé primaire de type Long
public interface PaymentRepository extends JpaRepository<Payment, Long> {

    // Recherche un paiement par l'identifiant de l'étudiant et sa référence (utile pour l'idempotence)
    Optional<Payment> findByStudentIdAndPaymentRef(Long studentId, String paymentRef);

    // Récupère tous les paiements d'un étudiant donné, triés du plus récent au plus ancien
    List<Payment> findByStudentIdOrderByCreatedAtDesc(Long studentId);

    // Récupère tous les paiements associés à une inscription donnée (utile pour l'endpoint interne)
    List<Payment> findByEnrollmentIdOrderByCreatedAtDesc(Long enrollmentId);
}