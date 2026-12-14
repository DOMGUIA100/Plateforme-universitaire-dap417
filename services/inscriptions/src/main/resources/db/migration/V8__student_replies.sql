-- Amélioration 20 : l'étudiant répond au message de l'agent depuis « Mon dossier ».
-- La réponse est tracée dans l'historique (kind = REPLY) ; student_replied_at signale à l'agent
-- une réponse pas encore traitée (remis à NULL dès que l'agent écrit ou change le statut).
ALTER TABLE enrollment_history DROP CONSTRAINT chk_enrollment_history_kind;
ALTER TABLE enrollment_history ADD CONSTRAINT chk_enrollment_history_kind CHECK (kind IN ('TRANSITION', 'MESSAGE', 'REPLY'));
ALTER TABLE enrollments ADD COLUMN student_replied_at TIMESTAMPTZ;
