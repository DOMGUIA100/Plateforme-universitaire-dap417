# Conformité des services réels au contrat

Exécuté le 07/12/2026 à 08:59 avec `docs/api/scripts/contract_smoke.py`.

| Service | Cas | Appel | Attendu | Reçu | Verdict |
|---|---|---|---|---|---|
| auth | Compte étudiant (service Authentification) | `POST /api/auth/register` | 201 | 201 | conforme |
| auth | Compte 2e étudiant (service Authentification) | `POST /api/auth/register` | 201 | 201 | conforme |
| auth | Connexion de l'agent des inscriptions (démonstration) | `POST /api/auth/login` | 200 | 200 | conforme |
| enrollments | Catalogue public | `GET /api/formations` | 200 | 200 | conforme |
| enrollments | [S01] Sans jeton | `GET /api/enrollments/my` | 401 | 401 | conforme |
| enrollments | [S01] Jeton falsifié (autre clé) | `GET /api/enrollments/my` | 401 | 401 | conforme |
| students | [S01] Jeton HS256 de développement refusé | `GET /api/students/me` | 401 | 401 | conforme |
| students | Profil absent | `GET /api/students/me` | 404 | 404 | code correct, **format en écart** |
| students | [N3] Profil incomplet refusé | `POST /api/students/profile` | 422 | 400 | **comportement en écart** |
| students | Création du profil | `POST /api/students/profile` | 201 | 201 | conforme |
| students | Création du profil (2e étudiant) | `POST /api/students/profile` | 201 | 201 | conforme |
| students | Lecture du profil | `GET /api/students/me` | 200 | 200 | conforme |
| students | [S03] Profil d'un autre étudiant | `GET /api/students/{userId}` | 403 | 403 | code correct, **format en écart** |
| enrollments | [A01] Mes demandes (aucune) | `GET /api/enrollments/my` | 200 | 200 | code correct, **format en écart** |
| enrollments | [RG1/RG2] Demande sans pièces : créée INCOMPLET | `POST /api/enrollments` | 201 | 201 | code correct, **format en écart** |
| enrollments | [A05] Seconde demande la même année (RG6) | `POST /api/enrollments` | 409 | 409 | code correct, **format en écart** |
| enrollments | [S03] Demande d'un autre étudiant (RG3) | `GET /api/enrollments/{id}` | 403 | 403 | code correct, **format en écart** |
| enrollments | [S02] Étudiant qui décide d'une demande | `PATCH /api/enrollments/{id}/decide` | 403 | 403 | code correct, **format en écart** |
| enrollments | [S02] Liste des demandes réservée aux agents | `GET /api/enrollments` | 403 | 403 | code correct, **format en écart** |
| enrollments | Liste des demandes (agent) | `GET /api/enrollments` | 200 | 200 | code correct, **format en écart** |
| enrollments | Demande inexistante | `GET /api/enrollments/{id}` | 404 | 404 | code correct, **format en écart** |
| auth | Connexion administrateur | `POST /api/auth/login` | 200 | 200 | conforme |
| auth | Connexion étudiante | `POST /api/auth/login` | 200 | 200 | conforme |
| payments | [S04] Route interne appelée de l'extérieur, jeton ADMIN | `GET /api/payments/internal/by-enrollment/{enrollmentId}` | 403 | 403 | conforme |
| payments | [S04] Route interne déguisée (%69nternal), sans jeton | `GET /api/payments/internal/by-enrollment/{enrollmentId}` | 403 | 403 | conforme |
| payments | [§10] Service non déployé : 503 et non 500 | `GET /api/payments/my` | 503 | 503 | conforme |
| gateway | [BF13] Santé des services (ADMIN) | `GET /api/admin/services/health` | 200 | 200 | conforme |
| gateway | [S02] Santé des services refusée à un étudiant | `GET /api/admin/services/health` | 403 | 403 | conforme |
| gateway | [S01] Santé des services sans jeton | `GET /api/admin/services/health` | 401 | 401 | conforme |

**Comportement (code HTTP et règle métier) : 28 appels corrects sur 29.**  
**Conformité complète (code et format) : 18 sur 29.**

## Écarts constatés

### Profil absent — `GET /api/students/me`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [N3] Profil incomplet refusé — `POST /api/students/profile`
- code 400 reçu, attendu 422
- code 400 non documenté pour POST /api/students/profile

### [S03] Profil d'un autre étudiant — `GET /api/students/{userId}`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [A01] Mes demandes (aucune) — `GET /api/enrollments/my`
- (racine) : 'page' is a required property
- champs absents du contrat : `(racine).empty`, `(racine).first`, `(racine).last`, `(racine).number`, `(racine).numberOfElements`, `(racine).pageable`, `(racine).size`, `(racine).sort`, `(racine).totalElements`, `(racine).totalPages`

### [RG1/RG2] Demande sans pièces : créée INCOMPLET — `POST /api/enrollments`
- createdAt : '2026-12-07T07:59:30.818004237' is not a 'date-time'
- updatedAt : '2026-12-07T07:59:30.818004237' is not a 'date-time'

### [A05] Seconde demande la même année (RG6) — `POST /api/enrollments`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [S03] Demande d'un autre étudiant (RG3) — `GET /api/enrollments/{id}`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [S02] Étudiant qui décide d'une demande — `PATCH /api/enrollments/{id}/decide`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [S02] Liste des demandes réservée aux agents — `GET /api/enrollments`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### Liste des demandes (agent) — `GET /api/enrollments`
- (racine) : 'page' is a required property
- content/0/createdAt : '2026-12-07T07:59:30.818004' is not a 'date-time'
- content/0/updatedAt : '2026-12-07T07:59:30.818004' is not a 'date-time'
- champs absents du contrat : `(racine).empty`, `(racine).first`, `(racine).last`, `(racine).number`, `(racine).numberOfElements`, `(racine).pageable`, `(racine).size`, `(racine).sort`, `(racine).totalElements`, `(racine).totalPages`

### Demande inexistante — `GET /api/enrollments/{id}`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

