-- Amélioration 22 : date limite d'inscription par formation (incluse). NULL : pas de date limite.
ALTER TABLE formations ADD COLUMN closes_on DATE;
-- Formations de démonstration 2026-2027 : clôture fin février 2027.
UPDATE formations SET closes_on = DATE '2027-02-28' WHERE academic_year = '2026-2027';
-- Relance « clôture dans 3 jours » déjà envoyée pour ce dossier incomplet.
ALTER TABLE enrollments ADD COLUMN closing_reminder_sent BOOLEAN NOT NULL DEFAULT FALSE;
