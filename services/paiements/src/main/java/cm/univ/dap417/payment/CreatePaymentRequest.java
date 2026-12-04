// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Importe les annotations de validation Jakarta Bean Validation
import jakarta.validation.constraints.*;
// Importe BigDecimal pour le montant
import java.math.BigDecimal;

// Définit un "record" Java immuable représentant le corps JSON attendu sur POST /api/payments
public record CreatePaymentRequest(
        // L'identifiant d'inscription est obligatoire (non nul)
        @NotNull(message = "enrollmentId est obligatoire")
        // Champ enrollmentId
        Long enrollmentId,

        // Le montant est obligatoire et doit être strictement positif (> 0)
        @NotNull(message = "amount est obligatoire")
        // Vérifie que le montant est supérieur à 0
        @DecimalMin(value = "0.01", message = "amount doit être supérieur à 0")
        // Champ amount
        BigDecimal amount,

        // Le canal de paiement est obligatoire
        @NotNull(message = "channel est obligatoire")
        // Champ channel (enum PaymentChannel)
        PaymentChannel channel,

        // La référence de paiement est obligatoire et ne doit pas être vide
        @NotBlank(message = "paymentRef est obligatoire")
        // Champ paymentRef
        String paymentRef
) {}