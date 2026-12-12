-- Amélioration 19 : l'agent peut écrire à l'étudiant. Le message est tracé dans l'historique
-- (kind = MESSAGE, statut inchangé) à côté des changements d'état (kind = TRANSITION).
ALTER TABLE enrollment_history ADD COLUMN kind VARCHAR(20) NOT NULL DEFAULT 'TRANSITION';
ALTER TABLE enrollment_history ADD CONSTRAINT chk_enrollment_history_kind CHECK (kind IN ('TRANSITION', 'MESSAGE'));
