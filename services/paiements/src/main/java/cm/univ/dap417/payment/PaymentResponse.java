// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Importe BigDecimal pour le montant retourné
import java.math.BigDecimal;
// Importe Instant pour les dates retournées
import java.time.Instant;

// Définit un "record" immuable représentant la réponse JSON renvoyée par l'API
public record PaymentResponse(
        // Identifiant du paiement
        Long id,
        // Identifiant de l'inscription
        Long enrollmentId,
        // Identifiant de l'étudiant
        Long studentId,
        // Montant payé
        BigDecimal amount,
        // Canal de paiement utilisé
        PaymentChannel channel,
        // Statut courant (EN_ATTENTE, CONFIRME, ECHOUE, ANNULE)
        PaymentStatus status,
        // Référence unique côté client/étudiant
        String paymentRef,
        // Date de création
        Instant createdAt,
        // Date de dernière mise à jour
        Instant updatedAt
) {
    // Méthode statique utilitaire pour convertir une entité Payment en PaymentResponse
    public static PaymentResponse fromEntity(Payment payment) {
        // Construit et retourne le record PaymentResponse à partir des champs de Payment
        return new PaymentResponse(
                // Copie l'id
                payment.getId(),
                // Copie l'enrollmentId
                payment.getEnrollmentId(),
                // Copie le studentId
                payment.getStudentId(),
                // Copie l'amount
                payment.getAmount(),
                // Copie le channel
                payment.getChannel(),
                // Copie le status
                payment.getStatus(),
                // Copie le paymentRef
                payment.getPaymentRef(),
                // Copie createdAt
                payment.getCreatedAt(),
                // Copie updatedAt
                payment.getUpdatedAt()
        );
    }
}