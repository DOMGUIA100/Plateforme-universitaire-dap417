-- Comptes utilisateurs (service Authentification, schéma schema_auth).
CREATE TABLE user_accounts (
    id            UUID         PRIMARY KEY,
    email         VARCHAR(255) NOT NULL,
    password_hash VARCHAR(100) NOT NULL,
    first_name    VARCHAR(100) NOT NULL,
    last_name     VARCHAR(100) NOT NULL,
    role          VARCHAR(30)  NOT NULL
        CHECK (role IN ('STUDENT', 'INSCRIPTION_AGENT', 'FINANCE_AGENT', 'ACADEMIC_AGENT', 'ADMIN')),
    enabled       BOOLEAN      NOT NULL DEFAULT TRUE,
    created_at    TIMESTAMPTZ  NOT NULL,
    updated_at    TIMESTAMPTZ  NOT NULL
);

-- Les adresses sont enregistrées en minuscules : l'unicité ne dépend pas de la casse.
CREATE UNIQUE INDEX ux_user_accounts_email ON user_accounts (email);
CREATE INDEX ix_user_accounts_role ON user_accounts (role);

-- Traçabilité des changements de rôle (RG5) : qui, quand, avant, après.
CREATE TABLE role_changes (
    id          UUID        PRIMARY KEY,
    user_id     UUID        NOT NULL REFERENCES user_accounts (id),
    old_role    VARCHAR(30) NOT NULL,
    new_role    VARCHAR(30) NOT NULL,
    changed_by  UUID        NOT NULL,
    changed_at  TIMESTAMPTZ NOT NULL,
    correlation_id VARCHAR(64)
);

CREATE INDEX ix_role_changes_user ON role_changes (user_id, changed_at DESC);
