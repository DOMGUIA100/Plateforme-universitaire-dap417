-- Alignement sur le contrat (docs/api/openapi.yaml, schémas Result*) : la table de développement de M3
-- (identifiants BIGSERIAL, semestre 1/2, colonnes course_*/score) ne contenait aucune donnée réelle.
-- Elle est remplacée ; l'historique Flyway V1-V2 reste intact.
DROP TABLE IF EXISTS results;

CREATE TABLE results (
    id              UUID PRIMARY KEY,
    student_user_id UUID         NOT NULL,
    academic_year   VARCHAR(9)   NOT NULL,
    semester        VARCHAR(2)   NOT NULL,
    ue_code         VARCHAR(20)  NOT NULL,
    ue_title        VARCHAR(200) NOT NULL,
    credits         SMALLINT     NOT NULL,
    grade           NUMERIC(4,2) NOT NULL,
    status          VARCHAR(10)  NOT NULL DEFAULT 'BROUILLON',
    entered_by      UUID         NOT NULL,
    published_by    UUID,
    published_at    TIMESTAMPTZ,
    created_at      TIMESTAMPTZ  NOT NULL,
    updated_at      TIMESTAMPTZ  NOT NULL,
    CONSTRAINT chk_results_academic_year CHECK (academic_year ~ '^20[0-9]{2}-20[0-9]{2}$'),
    CONSTRAINT chk_results_semester      CHECK (semester IN ('S1', 'S2')),
    CONSTRAINT chk_results_credits       CHECK (credits BETWEEN 1 AND 30),
    CONSTRAINT chk_results_grade         CHECK (grade >= 0 AND grade <= 20),
    CONSTRAINT chk_results_status        CHECK (status IN ('BROUILLON', 'VALIDE')),
    -- RG4 : une note publiée porte toujours son auteur et sa date de publication.
    CONSTRAINT chk_results_publication   CHECK (
        (status = 'BROUILLON' AND published_by IS NULL AND published_at IS NULL)
        OR (status = 'VALIDE' AND published_by IS NOT NULL AND published_at IS NOT NULL)),
    CONSTRAINT uk_results_student_ue_period UNIQUE (student_user_id, academic_year, semester, ue_code)
);

CREATE INDEX idx_results_student_status ON results (student_user_id, status);
CREATE INDEX idx_results_period_status  ON results (academic_year, semester, status);

-- RG5 : chaque publication est tracée (qui, quand, quoi).
CREATE TABLE result_publications (
    id              UUID PRIMARY KEY,
    academic_year   VARCHAR(9)   NOT NULL,
    semester        VARCHAR(2)   NOT NULL,
    ue_codes        VARCHAR(2000),
    published_count INTEGER      NOT NULL,
    published_by    UUID         NOT NULL,
    published_at    TIMESTAMPTZ  NOT NULL
);
