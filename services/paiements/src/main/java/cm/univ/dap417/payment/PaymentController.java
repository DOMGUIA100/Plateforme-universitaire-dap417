// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Importe @Valid pour déclencher la validation des champs de CreatePaymentRequest
import jakarta.validation.Valid;
// Importe RequiredArgsConstructor de Lombok pour injecter PaymentService
import lombok.RequiredArgsConstructor;
// Importe HttpStatus pour renvoyer 201 CREATED ou 200 OK
import org.springframework.http.HttpStatus;
// Importe ResponseEntity pour contrôler finement le statut HTTP et le corps de la réponse
import org.springframework.http.ResponseEntity;
// Importe les annotations Spring MVC pour exposer une API REST JSON
import org.springframework.web.bind.annotation.*;
// Importe List
import java.util.List;

// Indique que cette classe est un contrôleur REST (ses méthodes renvoient directement du JSON)
@RestController
// Préfixe commun à toutes les routes de ce contrôleur : /api/payments
@RequestMapping("/api/payments")
// Génère un constructeur injectant PaymentService
@RequiredArgsConstructor
// Déclare la classe PaymentController
public class PaymentController {

    // Service métier injecté par Spring
    private final PaymentService paymentService;

    // Endpoint POST /api/payments pour créer un paiement (avec idempotence sur paymentRef)
    @PostMapping
    // Reçoit l'en-tête X-User-Id et le corps JSON validé CreatePaymentRequest
    public ResponseEntity<PaymentResponse> createPayment(
            // Récupère l'identifiant utilisateur depuis l'en-tête HTTP X-User-Id
            @RequestHeader("X-User-Id") Long studentId,
            // Valide et désérialise le JSON entrant en CreatePaymentRequest
            @Valid @RequestBody CreatePaymentRequest request
    ) {
        // Appelle le service pour créer ou récupérer le paiement existant
        PaymentService.CreatePaymentResult result = paymentService.createPayment(studentId, request);

        // Si le paiement vient d'être créé, renvoie HTTP 201 Created ; sinon renvoie HTTP 200 OK
        HttpStatus status = result.created() ? HttpStatus.CREATED : HttpStatus.OK;

        // Retourne la réponse avec le statut HTTP approprié et le JSON du paiement
        return ResponseEntity.status(status).body(result.payment());
    }

    // Endpoint GET /api/payments/my pour consulter les paiements de l'utilisateur courant
    @GetMapping("/my")
    // Lit X-User-Id dans l'en-tête et retourne la liste des paiements de cet utilisateur
    public ResponseEntity<List<PaymentResponse>> getMyPayments(
            // Identifiant utilisateur passé via X-User-Id
            @RequestHeader("X-User-Id") Long studentId
    ) {
        // Retourne HTTP 200 OK avec la liste des paiements de l'étudiant
        return ResponseEntity.ok(paymentService.getMyPayments(studentId));
    }

    // Endpoint interne GET /api/payments/internal/by-enrollment/{enrollmentId}
    @GetMapping("/internal/by-enrollment/{enrollmentId}")
    // Récupère les paiements associés à une inscription donnée
    public ResponseEntity<List<PaymentResponse>> getByEnrollment(
            // Extrait {enrollmentId} depuis l'URL
            @PathVariable Long enrollmentId
    ) {
        // Retourne HTTP 200 OK avec la liste des paiements de cette inscription
        return ResponseEntity.ok(paymentService.getByEnrollmentId(enrollmentId));
    }
}