// Déclare le package unique du service de paiement
package cm.univ.dap417.payment;

// Définit l'énumération des statuts possibles d'un paiement selon le contrat partagé
public enum PaymentStatus {
    // Paiement créé et enregistré, en attente de confirmation
    EN_ATTENTE,
    // Paiement validé et confirmé (état final attendu par le service d'inscription)
    CONFIRME,
    // Paiement refusé ou en échec (état final)
    ECHOUE,
    // Paiement annulé (état final)
    ANNULE
}