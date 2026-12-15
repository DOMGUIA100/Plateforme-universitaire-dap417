-- Date du dernier changement de statut. updated_at bouge à chaque enregistrement (réponse de l'étudiant,
-- prise en charge…) : « Mon dossier » et les relances ont besoin de la date d'entrée dans le statut actuel.
ALTER TABLE enrollments ADD COLUMN status_changed_at TIMESTAMPTZ;
UPDATE enrollments SET status_changed_at = updated_at;
ALTER TABLE enrollments ALTER COLUMN status_changed_at SET NOT NULL;
