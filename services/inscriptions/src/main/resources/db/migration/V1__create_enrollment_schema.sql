CREATE TABLE formations (
    id UUID PRIMARY KEY,
    code VARCHAR(30) NOT NULL UNIQUE,
    title VARCHAR(160) NOT NULL,
    academic_year VARCHAR(20) NOT NULL,
    tuition_fee NUMERIC(10,2) NOT NULL CHECK (tuition_fee >= 0),
    active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE enrollments (
    id UUID PRIMARY KEY,
    student_user_id UUID NOT NULL,
    matricule VARCHAR(30) NOT NULL,
    formation_id UUID NOT NULL REFERENCES formations(id),
    academic_year VARCHAR(20) NOT NULL,
    type VARCHAR(30) NOT NULL CHECK (type IN ('INSCRIPTION','REINSCRIPTION')),
    status VARCHAR(30) NOT NULL CHECK (status IN ('SOUMIS','EN_COURS_VERIFICATION','INCOMPLET','A_VERIFIER','VALIDE','REJETE')),
    payment_ref VARCHAR(80),
    rejection_reason VARCHAR(1000),
    decided_by UUID,
    decided_at TIMESTAMP,
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);
-- RG6 : une seule demande active par étudiant et année; une demande REJETE n'empêche pas un nouveau dépôt.
CREATE UNIQUE INDEX uq_active_enrollment
    ON enrollments(student_user_id, academic_year)
    WHERE status <> 'REJETE';
CREATE INDEX idx_enrollments_student ON enrollments(student_user_id, created_at DESC);
CREATE INDEX idx_enrollments_status ON enrollments(status, created_at DESC);

CREATE TABLE enrollment_history (
    id UUID PRIMARY KEY,
    enrollment_id UUID NOT NULL REFERENCES enrollments(id) ON DELETE CASCADE,
    from_status VARCHAR(30),
    to_status VARCHAR(30) NOT NULL,
    actor_user_id UUID,
    comment VARCHAR(1000),
    correlation_id VARCHAR(100),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_enrollment_history_enrollment ON enrollment_history(enrollment_id, created_at DESC);
