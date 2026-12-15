
-- V3 : rendre les cles d'idempotence specifiques a chaque etudiant

ALTER TABLE schema_payments.payments
    DROP CONSTRAINT payments_idempotency_key_key;

ALTER TABLE schema_payments.payments
    ADD CONSTRAINT uk_payments_student_idempotency
    UNIQUE (student_user_id, idempotency_key);
