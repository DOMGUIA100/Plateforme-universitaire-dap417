-- Service Notifications (M1) : une ligne par notification.
-- Dans l'application, elle est visible dès son enregistrement ; delivery_status suit l'envoi par e-mail
-- (file de reprise du scénario 5 : relecture chaque minute, 5 essais au plus).
CREATE TABLE notifications (
    id               UUID PRIMARY KEY,
    recipient_user_id UUID NOT NULL,
    recipient_email  VARCHAR(254),
    source_service   VARCHAR(50)   NOT NULL,
    event_type       VARCHAR(40)   NOT NULL,
    title            VARCHAR(200)  NOT NULL,
    message          VARCHAR(2000) NOT NULL,
    channel          VARCHAR(20)   NOT NULL,
    is_read          BOOLEAN       NOT NULL DEFAULT FALSE,
    read_at          TIMESTAMPTZ,
    delivery_status  VARCHAR(20)   NOT NULL,
    attempts         INTEGER       NOT NULL DEFAULT 0,
    next_attempt_at  TIMESTAMPTZ,
    last_error       VARCHAR(500),
    sent_at          TIMESTAMPTZ,
    correlation_id   VARCHAR(100),
    created_at       TIMESTAMPTZ   NOT NULL,
    CONSTRAINT chk_notifications_channel CHECK (channel IN ('IN_APP', 'EMAIL', 'IN_APP_AND_EMAIL')),
    CONSTRAINT chk_notifications_delivery CHECK (delivery_status IN ('A_ENVOYER', 'ENVOYE', 'ECHEC')),
    CONSTRAINT chk_notifications_attempts CHECK (attempts >= 0)
);

CREATE INDEX idx_notifications_recipient ON notifications (recipient_user_id, created_at DESC);
CREATE INDEX idx_notifications_unread ON notifications (recipient_user_id) WHERE NOT is_read;
CREATE INDEX idx_notifications_due ON notifications (next_attempt_at) WHERE delivery_status = 'A_ENVOYER';
