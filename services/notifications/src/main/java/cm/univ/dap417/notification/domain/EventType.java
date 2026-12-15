package cm.univ.dap417.notification.domain;

/** Types d'événement du contrat (NotificationEventType). */
public enum EventType {
    ENROLLMENT_SUBMITTED, ENROLLMENT_INCOMPLETE, ENROLLMENT_IN_REVIEW, ENROLLMENT_VALIDATED, ENROLLMENT_REJECTED,
    ENROLLMENT_MESSAGE, DOCUMENT_REVIEWED, PAYMENT_CONFIRMED, PAYMENT_FAILED, RESULTS_PUBLISHED, FINANCIAL_ALERT,
    /** Amélioration 21 : relance de l'étudiant (dossier incomplet depuis 3 puis 7 jours). */
    ENROLLMENT_REMINDER,
    /** Amélioration 21 : récapitulatif quotidien de l'agent (demandes en attente depuis plus de 3 jours). */
    AGENT_DIGEST
}
