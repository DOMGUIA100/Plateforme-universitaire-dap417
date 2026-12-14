-- Amélioration 24 : l'agent qui a pris la demande en charge, pour éviter que deux agents traitent le même dossier.
ALTER TABLE enrollments ADD COLUMN reviewer_id UUID;
ALTER TABLE enrollments ADD COLUMN reviewer_name VARCHAR(200);
ALTER TABLE enrollments ADD COLUMN taken_at TIMESTAMPTZ;
