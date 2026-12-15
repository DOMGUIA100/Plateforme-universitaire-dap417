-- Le schéma schema_results est créé par infra/postgres/init-schemas.sql (propriétaire result_user) :
-- result_user n'a pas le droit CREATE sur la base, même avec IF NOT EXISTS.

CREATE TABLE schema_results.results (
    id BIGSERIAL PRIMARY KEY,

    student_user_id BIGINT NOT NULL,
    matricule VARCHAR(50) NOT NULL,

    academic_year VARCHAR(9) NOT NULL,
    semester SMALLINT NOT NULL,

    course_code VARCHAR(30) NOT NULL,
    course_title VARCHAR(255) NOT NULL,
    credits SMALLINT NOT NULL,

    score NUMERIC(4,2) NOT NULL,

    status VARCHAR(20) NOT NULL DEFAULT 'BROUILLON',

    validated_by BIGINT,
    validated_at TIMESTAMP,

    created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT chk_results_academic_year
        CHECK (academic_year ~ '^[0-9]{4}-[0-9]{4}$'),

    CONSTRAINT chk_results_semester
        CHECK (semester IN (1, 2)),

    CONSTRAINT chk_results_credits
        CHECK (credits > 0),

    CONSTRAINT chk_results_score
        CHECK (score >= 0 AND score <= 20),

    CONSTRAINT chk_results_status
        CHECK (status IN ('BROUILLON', 'VALIDE')),

    CONSTRAINT chk_results_validation
        CHECK (
            (status = 'BROUILLON' AND validated_by IS NULL AND validated_at IS NULL)
            OR
            (status = 'VALIDE' AND validated_by IS NOT NULL AND validated_at IS NOT NULL)
        ),

    CONSTRAINT uk_results_student_course_period
        UNIQUE (student_user_id, academic_year, semester, course_code)
);

CREATE INDEX idx_results_student_status
    ON schema_results.results (student_user_id, status);

CREATE INDEX idx_results_academic_period
    ON schema_results.results (academic_year, semester);
