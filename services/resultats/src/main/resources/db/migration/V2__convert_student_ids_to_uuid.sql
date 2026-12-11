ALTER TABLE schema_results.results
    ALTER COLUMN student_user_id TYPE UUID
    USING NULL::UUID;

ALTER TABLE schema_results.results
    ALTER COLUMN validated_by TYPE UUID
    USING NULL::UUID;
