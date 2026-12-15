-- V5 : alignement sur le contrat (docs/api/openapi.yaml, CONVENTIONS M3-1 à M3-10).
-- Les tables V1 à V4 (identifiants BIGINT, montant décimal, canaux CARTE/HORS_LIGNE, un seul paiement par
-- inscription) ne servaient qu'en développement : elles sont remplacées. Un paiement ECHOUE peut être retenté.
DROP TABLE IF EXISTS payment_callbacks;
DROP TABLE IF EXISTS payments;

CREATE SEQUENCE payment_ref_seq START 1;

CREATE TABLE payments (
    id                   UUID PRIMARY KEY,
    payment_ref          VARCHAR(30)  NOT NULL UNIQUE,
    enrollment_id        UUID         NOT NULL,
    student_user_id      UUID         NOT NULL,
    -- Adresse lue dans le jeton à la création : pour l'e-mail de confirmation ou de refus.
    student_email        VARCHAR(254),
    idempotency_key      VARCHAR(64)  NOT NULL,
    amount               BIGINT       NOT NULL CHECK (amount >= 1),
    channel              VARCHAR(20)  NOT NULL CHECK (channel IN ('MOBILE_MONEY', 'CARD', 'CASH', 'TRANSFER')),
    status               VARCHAR(20)  NOT NULL CHECK (status IN ('EN_ATTENTE', 'CONFIRME', 'ECHOUE', 'ANNULE')),
    confirmed_by         UUID,
    confirmation_comment VARCHAR(500),
    created_at           TIMESTAMPTZ  NOT NULL,
    updated_at           TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uk_payments_student_idempotency UNIQUE (student_user_id, idempotency_key)
);
-- Au plus un paiement en cours ou confirmé par inscription (N8 : jamais de double paiement).
CREATE UNIQUE INDEX uk_payments_enrollment_active ON payments (enrollment_id)
    WHERE status IN ('EN_ATTENTE', 'CONFIRME');
CREATE INDEX idx_payments_student ON payments (student_user_id, created_at DESC);
CREATE INDEX idx_payments_status ON payments (status, created_at DESC);

-- Trace de chaque rappel reçu, même ignoré (scénario 2 : doublon, paiement déjà final).
CREATE TABLE payment_callbacks (
    id          UUID PRIMARY KEY,
    event_id    VARCHAR(100) NOT NULL,
    payment_ref VARCHAR(30)  NOT NULL,
    status      VARCHAR(10)  NOT NULL,
    outcome     VARCHAR(20)  NOT NULL CHECK (outcome IN ('APPLIQUE', 'DEJA_FINAL', 'DOUBLON')),
    received_at TIMESTAMPTZ  NOT NULL
);
CREATE INDEX idx_callbacks_event ON payment_callbacks (event_id);
CREATE INDEX idx_callbacks_payment_ref ON payment_callbacks (payment_ref);

-- Alertes financières (BF9, scénario 4) : dossier rejeté alors que le paiement est confirmé.
CREATE TABLE financial_alerts (
    id            UUID PRIMARY KEY,
    type          VARCHAR(40)  NOT NULL CHECK (type IN ('REJECTED_AFTER_PAYMENT')),
    payment_id    UUID         NOT NULL REFERENCES payments (id),
    payment_ref   VARCHAR(30)  NOT NULL,
    enrollment_id UUID         NOT NULL,
    amount        BIGINT       NOT NULL,
    message       VARCHAR(500) NOT NULL,
    resolved      BOOLEAN      NOT NULL DEFAULT FALSE,
    created_at    TIMESTAMPTZ  NOT NULL,
    CONSTRAINT uk_alerts_payment_type UNIQUE (payment_id, type)
);
CREATE INDEX idx_alerts_resolved ON financial_alerts (resolved, created_at DESC);
