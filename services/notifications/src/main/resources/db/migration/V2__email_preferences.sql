-- Amélioration 23 : choix de l'utilisateur pour les e-mails facultatifs (« Mes préférences »).
-- email_events : événements facultatifs pour lesquels il veut un e-mail, séparés par des virgules.
-- Pas de ligne : réglage par défaut (notifications.email-events). Les e-mails essentiels ne sont pas réglables.
CREATE TABLE email_preferences (
    user_id      UUID PRIMARY KEY,
    email_events VARCHAR(500) NOT NULL,
    updated_at   TIMESTAMPTZ  NOT NULL
);
