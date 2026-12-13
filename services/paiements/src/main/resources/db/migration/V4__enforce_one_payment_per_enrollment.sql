-- V4 : garantir un seul paiement par inscription

ALTER TABLE schema_payments.payments
    ADD CONSTRAINT uk_payments_enrollment
    UNIQUE (enrollment_id);