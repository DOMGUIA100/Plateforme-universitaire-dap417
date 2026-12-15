-- Amélioration 21 : relances déjà envoyées pour le dossier INCOMPLET actuel (0, 1 après 3 jours, 2 après 7 jours).
-- Remis à 0 à chaque changement de statut.
ALTER TABLE enrollments ADD COLUMN incomplete_reminders SMALLINT NOT NULL DEFAULT 0;
