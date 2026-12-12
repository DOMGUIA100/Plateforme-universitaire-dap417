-- Dernière nouvelle soumission par l'étudiant après un dossier INCOMPLET (« dossier révisé » dans la file de l'agent).
ALTER TABLE enrollments ADD COLUMN resubmitted_at TIMESTAMPTZ;
