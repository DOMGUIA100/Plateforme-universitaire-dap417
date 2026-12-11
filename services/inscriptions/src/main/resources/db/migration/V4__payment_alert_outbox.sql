CREATE TABLE payment_alert_outbox (
    id UUID PRIMARY KEY,
    enrollment_id UUID NOT NULL,
    correlation_id VARCHAR(100),
    status VARCHAR(20) NOT NULL DEFAULT 'A_ENVOYER' CHECK (status IN ('A_ENVOYER', 'ENVOYEE')),
    retry_count INTEGER NOT NULL DEFAULT 0 CHECK (retry_count >= 0),
    next_attempt_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    delivered_at TIMESTAMPTZ,
    last_error VARCHAR(1000)
);
CREATE INDEX idx_payment_alert_outbox_pending
    ON payment_alert_outbox(status, next_attempt_at, created_at);
