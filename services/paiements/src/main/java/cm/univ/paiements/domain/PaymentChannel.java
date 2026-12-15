package cm.univ.paiements.domain;

/**
 * Moyens de paiement du contrat. Mobile Money et carte passent par l'opérateur (rappel signé) ;
 * espèces et virement se règlent à la caisse et sont confirmés hors ligne par l'agent financier (BF9).
 */
public enum PaymentChannel {
    MOBILE_MONEY, CARD, CASH, TRANSFER;

    public boolean isOnline() { return this == MOBILE_MONEY || this == CARD; }
}
