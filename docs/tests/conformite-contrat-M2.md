# Conformité des services réels au contrat

Exécuté le 06/12/2026 à 18:51 avec `docs/api/scripts/contract_smoke.py`.

| Service | Cas | Appel | Attendu | Reçu | Verdict |
|---|---|---|---|---|---|
| enrollments | Catalogue public | `GET /api/formations` | 200 | 200 | conforme |
| enrollments | [S01] Sans jeton | `GET /api/enrollments/my` | 401 | 401 | code correct, **format en écart** |
| enrollments | [S01] Jeton falsifié (autre clé) | `GET /api/enrollments/my` | 401 | 401 | code correct, **format en écart** |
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

**Comportement (code HTTP et règle métier) : 16 appels corrects sur 17.**  
**Conformité complète (code et format) : 4 sur 17.**

## Écarts constatés

### [S01] Sans jeton — `GET /api/enrollments/my`
- corps vide alors que le contrat en décrit un

### [S01] Jeton falsifié (autre clé) — `GET /api/enrollments/my`
- corps vide alors que le contrat en décrit un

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
- createdAt : '2026-12-06T17:51:51.941873927' is not a 'date-time'
- updatedAt : '2026-12-06T17:51:51.941873927' is not a 'date-time'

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
- content/0/createdAt : '2026-12-06T17:51:51.941874' is not a 'date-time'
- content/0/updatedAt : '2026-12-06T17:51:51.941874' is not a 'date-time'
- content/1/createdAt : '2026-12-06T16:04:01.59795' is not a 'date-time'
- content/1/updatedAt : '2026-12-06T16:04:01.59795' is not a 'date-time'
- content/2/createdAt : '2026-12-06T16:03:41.080567' is not a 'date-time'
- champs absents du contrat : `(racine).empty`, `(racine).first`, `(racine).last`, `(racine).number`, `(racine).numberOfElements`, `(racine).pageable`, `(racine).size`, `(racine).sort`, `(racine).totalElements`, `(racine).totalPages`

### Demande inexistante — `GET /api/enrollments/{id}`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

