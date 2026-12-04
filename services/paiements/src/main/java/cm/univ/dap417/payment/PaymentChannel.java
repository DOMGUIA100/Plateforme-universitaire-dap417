// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Définit les canaux / moyens de paiement acceptés par l'API
public enum PaymentChannel {
    // Paiement par Mobile Money (ex. MTN MoMo, Orange Money)
    MOBILE_MONEY,
    // Paiement par carte bancaire
    CARD,
    // Paiement en espèces / guichet
    CASH,
    // Virement bancaire
    TRANSFER
}