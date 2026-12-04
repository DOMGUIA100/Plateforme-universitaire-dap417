// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Importe RequiredArgsConstructor de Lombok pour injecter automatiquement les dépendances "final"
import lombok.RequiredArgsConstructor;
// Importe @Service pour déclarer cette classe comme bean de service Spring
import org.springframework.stereotype.Service;
// Importe @Transactional pour garantir l'atomicité des opérations en base
import org.springframework.transaction.annotation.Transactional;
// Importe List
import java.util.List;
// Importe Optional
import java.util.Optional;

// Marque la classe comme composant métier géré par Spring
@Service
// Génère un constructeur injectant tous les champs "final"
@RequiredArgsConstructor
// Déclare la classe PaymentService
public class PaymentService {

    // Référence vers le repository JPA injectée par constructeur
    private final PaymentRepository paymentRepository;

    // Record interne (ou paire) pour indiquer au contrôleur si le paiement vient d'être créé (true) ou retrouvé (false)
    public record CreatePaymentResult(PaymentResponse payment, boolean created) {}

    // Crée un paiement de manière idempotente selon (studentId, paymentRef)
    @Transactional
    // Méthode appelée par le contrôleur lors d'un POST /api/payments
    public CreatePaymentResult createPayment(Long studentId, CreatePaymentRequest request) {
        // Cherche si un paiement existe déjà pour cet étudiant et cette référence
        Optional<Payment> existing = paymentRepository.findByStudentIdAndPaymentRef(studentId, request.paymentRef());

        // Si un paiement existe déjà, on renvoie l'existant sans créer de doublon (idempotence)
        if (existing.isPresent()) {
            // created = false permettra au contrôleur de renvoyer un statut HTTP 200 OK
            return new CreatePaymentResult(PaymentResponse.fromEntity(existing.get()), false);
        }

        // Sinon, on construit une nouvelle entité Payment à partir de la requête et du studentId
        Payment newPayment = Payment.builder()
                // Renseigne l'inscription
                .enrollmentId(request.enrollmentId())
                // Renseigne l'étudiant
                .studentId(studentId)
                // Renseigne le montant
                .amount(request.amount())
                // Renseigne le canal
                .channel(request.channel())
                // Définit le statut initial à EN_ATTENTE
                .status(PaymentStatus.EN_ATTENTE)
                // Renseigne la référence d'idempotence
                .paymentRef(request.paymentRef())
                // Finalise la construction de l'objet
                .build();

        // Sauvegarde le nouveau paiement en base et récupère l'entité persistée (avec son ID généré)
        Payment saved = paymentRepository.save(newPayment);

        // created = true permettra au contrôleur de renvoyer un statut HTTP 201 Created
        return new CreatePaymentResult(PaymentResponse.fromEntity(saved), true);
    }

    // Récupère l'historique des paiements d'un étudiant
    @Transactional(readOnly = true)
    // Méthode appelée pour GET /api/payments/my
    public List<PaymentResponse> getMyPayments(Long studentId) {
        // Récupère les paiements de l'étudiant et convertit chaque entité en PaymentResponse
        return paymentRepository.findByStudentIdOrderByCreatedAtDesc(studentId)
                // Transforme la liste en stream
                .stream()
                // Mappe chaque Payment vers PaymentResponse
                .map(PaymentResponse::fromEntity)
                // Collecte le résultat dans une List
                .toList();
    }

    // Récupère les paiements liés à une inscription (pour l'appel interne depuis un autre service)
    @Transactional(readOnly = true)
    // Méthode appelée pour GET /api/payments/internal/by-enrollment/{enrollmentId}
    public List<PaymentResponse> getByEnrollmentId(Long enrollmentId) {
        // Recherche par enrollmentId et convertit en DTOs de réponse
        return paymentRepository.findByEnrollmentIdOrderByCreatedAtDesc(enrollmentId)
                // Transforme en stream
                .stream()
                // Mappe chaque Payment vers PaymentResponse
                .map(PaymentResponse::fromEntity)
                // Retourne une liste
                .toList();
    }
}