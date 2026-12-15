-- =====================================================
-- V2 : Conversion des identifiants externes en UUID
-- Les tables sont vides au moment de cette migration.
-- =====================================================

ALTER TABLE schema_payments.payments
    ALTER COLUMN enrollment_id TYPE UUID USING NULL::UUID,
    ALTER COLUMN student_user_id TYPE UUID USING NULL::UUID,
    ALTER COLUMN confirmed_by TYPE UUID USING NULL::UUID;
