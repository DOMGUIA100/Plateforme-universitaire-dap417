package cm.univ.paiements.domain;

/** Contrat : {@code EN_ATTENTE} → {@code CONFIRME} | {@code ECHOUE} | {@code ANNULE} (finals). */
public enum PaymentStatus {
    EN_ATTENTE, CONFIRME, ECHOUE, ANNULE;

    public boolean isFinal() { return this != EN_ATTENTE; }
}
