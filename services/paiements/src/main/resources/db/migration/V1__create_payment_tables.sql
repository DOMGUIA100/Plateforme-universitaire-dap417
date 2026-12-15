-- =====================================================
-- V1 : Création des tables du service de paiement
-- Schéma : schema_payments
-- =====================================================

CREATE TABLE payments (
    id BIGSERIAL PRIMARY KEY,

    payment_ref VARCHAR(50) NOT NULL UNIQUE,

    enrollment_id BIGINT NOT NULL,
    student_user_id BIGINT NOT NULL,

    idempotency_key VARCHAR(100) NOT NULL UNIQUE,

    amount NUMERIC(10, 2) NOT NULL
        CHECK (amount > 0),

    channel VARCHAR(20) NOT NULL
        CHECK (channel IN ('MOBILE_MONEY', 'CARTE', 'HORS_LIGNE')),

    status VARCHAR(20) NOT NULL DEFAULT 'EN_ATTENTE'
        CHECK (status IN ('EN_ATTENTE', 'CONFIRME', 'ECHOUE', 'ANNULE')),

    operator_tx_id VARCHAR(100),

    financial_alert BOOLEAN NOT NULL DEFAULT FALSE,

    confirmed_by BIGINT,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Historique des callbacks reçus de l'opérateur
CREATE TABLE payment_callbacks (
    id BIGSERIAL PRIMARY KEY,

    payment_ref VARCHAR(50) NOT NULL,

    raw_status VARCHAR(100) NOT NULL,

    signature_valid BOOLEAN NOT NULL,

    ignored_because_final BOOLEAN NOT NULL DEFAULT FALSE,

    received_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- Index pour accélérer les recherches
CREATE INDEX idx_payments_student_user
    ON payments(student_user_id);

CREATE INDEX idx_payments_enrollment
    ON payments(enrollment_id);

CREATE INDEX idx_payments_status
    ON payments(status);

CREATE INDEX idx_callbacks_payment_ref
    ON payment_callbacks(payment_ref);