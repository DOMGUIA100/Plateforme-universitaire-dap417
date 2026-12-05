CREATE TABLE students (
    id UUID PRIMARY KEY,
    user_id UUID NOT NULL UNIQUE,
    matricule VARCHAR(30) NOT NULL UNIQUE,
    first_name VARCHAR(100) NOT NULL,
    last_name VARCHAR(100) NOT NULL,
    email VARCHAR(255),
    birth_date DATE,
    phone VARCHAR(30),
    address VARCHAR(500),
    created_at TIMESTAMP NOT NULL,
    updated_at TIMESTAMP NOT NULL
);

CREATE TABLE student_documents (
    id UUID PRIMARY KEY,
    student_id UUID NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    doc_type VARCHAR(30) NOT NULL CHECK (doc_type IN ('CNI','BACCALAUREAT','RELEVE_NOTES','PHOTO')),
    original_filename VARCHAR(255) NOT NULL,
    mime_type VARCHAR(100) NOT NULL,
    size_bytes BIGINT NOT NULL CHECK (size_bytes > 0 AND size_bytes <= 5242880),
    storage_path VARCHAR(1000) NOT NULL,
    compliance_status VARCHAR(30) NOT NULL CHECK (compliance_status IN ('EN_ATTENTE','CONFORME','NON_CONFORME')),
    rejection_reason VARCHAR(1000),
    verified_by UUID,
    verified_at TIMESTAMP,
    uploaded_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_student_documents_student ON student_documents(student_id, uploaded_at DESC);
CREATE INDEX idx_student_documents_type_status ON student_documents(student_id, doc_type, compliance_status);

CREATE TABLE audit_logs (
    id UUID PRIMARY KEY,
    actor_user_id UUID,
    action VARCHAR(100) NOT NULL,
    target_id UUID NOT NULL,
    details TEXT,
    correlation_id VARCHAR(100),
    created_at TIMESTAMP NOT NULL
);
CREATE INDEX idx_student_audit_target ON audit_logs(target_id, created_at DESC);
