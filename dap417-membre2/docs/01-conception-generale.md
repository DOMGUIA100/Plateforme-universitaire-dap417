# 01 — Conception générale (contribution du membre 2)

## Objectif

Le membre 2 réalise le référentiel étudiant et l'orchestration du workflow des inscriptions. Le service Étudiants possède les profils et les métadonnées des pièces ; le service Inscriptions possède les formations, les demandes et leur historique.

## Périmètre fonctionnel

- Étudiant : créer son profil, déposer et consulter ses pièces, consulter son dossier et soumettre/suivre une inscription.
- Agent des inscriptions : consulter la file des demandes, examiner les pièces, prendre en charge, valider ou rejeter avec motif.
- Intégrations : Student Service appelle Notification Service en best-effort ; Enrollment Service orchestre Student Service, Payment Service et Notification Service.

## Données et propriété

| Service | Schéma | Tables principales | Propriétaire métier |
|---|---|---|---|
| Student | `schema_students` | `students`, `student_documents`, `audit_logs` | Membre 2 |
| Enrollment | `schema_enrollments` | `formations`, `enrollments`, `enrollment_history` | Membre 2 |

Les deux services utilisent PostgreSQL mais jamais les tables de l'autre service. Aucun lien SQL inter-schémas : les relations entre domaines utilisent `userId`, `matricule`, `enrollmentId` et `paymentRef`.

Le champ `email` est ajouté à `students` afin que le résumé interne puisse retourner le champ `email` demandé par le guide et faciliter les notifications.

## Règles métier

- RG1 : aucune demande ne devient `VALIDE` sans un paiement `CONFIRME`. Si Paiements est indisponible pendant la validation, la demande devient/reste `A_VERIFIER` et l'API renvoie `503`.
- RG2 : un dossier `INCOMPLET` ne peut pas être validé (`422`).
- RG3 : un étudiant ne consulte que ses données ; le contrôle d'appartenance est fait dans le service (`403`).
- RG5 : les décisions et opérations sensibles sont tracées avec acteur, action, date et `correlationId`.
- RG6 : index unique partiel sur `(student_user_id, academic_year)` tant que le statut n'est pas `REJETE` ; doublon actif = `409`.
- RG7 : chaque changement d'état déclenche une notification best-effort.

## Pièces justificatives

Types pris en charge : `CNI`, `BACCALAUREAT`, `RELEVE_NOTES`, `PHOTO`. Pour cette implémentation, les quatre pièces sont requises. Formats autorisés : PDF, JPEG et PNG. Taille maximale : 5 Mo. Les fichiers sont renommés avec UUID et stockés sur volume local ; PostgreSQL ne contient que les métadonnées et le chemin.

## États d'inscription

```mermaid
stateDiagram-v2
    [*] --> SOUMIS: dossier complet
    [*] --> INCOMPLET: pièces manquantes
    SOUMIS --> EN_COURS_VERIFICATION: prise en charge
    SOUMIS --> INCOMPLET: vérification pièces
    EN_COURS_VERIFICATION --> INCOMPLET: pièce non conforme
    INCOMPLET --> SOUMIS: pièces complétées / resoumission
    SOUMIS --> A_VERIFIER: service Paiements indisponible
    EN_COURS_VERIFICATION --> A_VERIFIER: service Paiements indisponible
    A_VERIFIER --> VALIDE: paiement confirmé
    SOUMIS --> VALIDE: paiement confirmé
    EN_COURS_VERIFICATION --> VALIDE: paiement confirmé
    SOUMIS --> REJETE: rejet motivé
    EN_COURS_VERIFICATION --> REJETE: rejet motivé
    A_VERIFIER --> REJETE: rejet motivé
    VALIDE --> [*]
    REJETE --> [*]
```

## Séquence de soumission et de validation

```mermaid
sequenceDiagram
    actor Etudiant
    participant API as Enrollment Service
    participant Student as Student Service
    participant Payment as Payment Service
    participant Notif as Notification Service
    Etudiant->>API: POST /api/enrollments
    API->>API: Contrôle RG6 (année)
    API->>Student: GET dossier-summary (timeout 3 s)
    Student-->>API: allDocsCompliant / missingDocs
    API->>API: Crée SOUMIS ou INCOMPLET + history
    API-->>Notif: POST notification (best-effort)
    API-->>Etudiant: 201 Created
    Note over API,Payment: Décision agent
    API->>Student: Re-vérifier la complétude
    API->>Payment: GET paiement par enrollmentId (timeout 3 s)
    alt Paiement CONFIRME
      API->>API: VALIDE + history
      API-->>Notif: Notification de décision
    else Paiement non confirmé
      API-->>Etudiant: 409 Conflict
    else Paiements indisponible
      API->>API: A_VERIFIER + history
      API-->>Etudiant: 503 Service Unavailable
    end
```

## Déploiement et sécurité

- Les deux applications sont autonomes et exposent leurs API REST.
- La Gateway commune devra router `/api/students/**` vers 8082 et `/api/enrollments/**`, `/api/formations/**` vers 8083.
- En production : JWT HS256 vérifié par chaque service, rôles contrôlés côté serveur, endpoints internes protégés par `X-Internal-Service-Token`, secrets en variables d'environnement.
- Le profil `demo` est destiné uniquement à la simulation locale ; il accepte des en-têtes de test et ne doit jamais être déployé.
