-- Paiement confirmé signalé par le service Paiements : tracé dans l'historique (kind = PAYMENT, statut inchangé)
-- pour que l'agent et l'étudiant le voient sans tenter une validation.
ALTER TABLE enrollment_history DROP CONSTRAINT chk_enrollment_history_kind;
ALTER TABLE enrollment_history ADD CONSTRAINT chk_enrollment_history_kind
    CHECK (kind IN ('TRANSITION', 'MESSAGE', 'REPLY', 'PAYMENT'));
