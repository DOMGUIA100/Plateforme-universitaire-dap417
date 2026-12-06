# Conformité des services réels au contrat

Exécuté le 06/12/2026 à 17:04 avec `docs/api/scripts/contract_smoke.py`.

| Service | Cas | Appel | Attendu | Reçu | Verdict |
|---|---|---|---|---|---|
| enrollments | Catalogue public | `GET /api/formations` | 200 | 200 | conforme |
| enrollments | Sans jeton | `GET /api/enrollments/my` | 401 | 401 | code correct, **format en écart** |
| enrollments | Jeton signé avec une autre clé | `GET /api/enrollments/my` | 401 | 401 | code correct, **format en écart** |
| students | Profil absent | `GET /api/students/me` | 404 | 404 | code correct, **format en écart** |
| students | Profil incomplet | `POST /api/students/profile` | 422 | 400 | **comportement en écart** |
| students | Création du profil | `POST /api/students/profile` | 201 | 201 | conforme |
| students | Lecture du profil | `GET /api/students/me` | 200 | 200 | conforme |
| enrollments | Mes demandes (aucune) | `GET /api/enrollments/my` | 200 | 200 | code correct, **format en écart** |
| enrollments | Demande sans pièces : créée INCOMPLET (RG1) | `POST /api/enrollments` | 201 | 201 | code correct, **format en écart** |
| enrollments | Seconde demande la même année (RG6) | `POST /api/enrollments` | 409 | 409 | code correct, **format en écart** |
| enrollments | Liste des demandes réservée aux agents | `GET /api/enrollments` | 403 | 403 | code correct, **format en écart** |
| enrollments | Liste des demandes (agent) | `GET /api/enrollments` | 200 | 200 | code correct, **format en écart** |
| enrollments | Demande inexistante | `GET /api/enrollments/{id}` | 404 | 404 | code correct, **format en écart** |

**Comportement (code HTTP et règle métier) : 12 appels corrects sur 13.**  
**Conformité complète (code et format) : 3 sur 13.**

## Écarts constatés

### Sans jeton — `GET /api/enrollments/my`
- corps vide alors que le contrat en décrit un

### Jeton signé avec une autre clé — `GET /api/enrollments/my`
- corps vide alors que le contrat en décrit un

### Profil absent — `GET /api/students/me`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### Profil incomplet — `POST /api/students/profile`
- code 400 reçu, attendu 422
- code 400 non documenté pour POST /api/students/profile

### Mes demandes (aucune) — `GET /api/enrollments/my`
- (racine) : 'page' is a required property
- champs absents du contrat : `(racine).empty`, `(racine).first`, `(racine).last`, `(racine).number`, `(racine).numberOfElements`, `(racine).pageable`, `(racine).size`, `(racine).sort`, `(racine).totalElements`, `(racine).totalPages`

### Demande sans pièces : créée INCOMPLET (RG1) — `POST /api/enrollments`
- createdAt : '2026-12-06T16:04:01.597950254' is not a 'date-time'
- updatedAt : '2026-12-06T16:04:01.597950254' is not a 'date-time'

### Seconde demande la même année (RG6) — `POST /api/enrollments`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### Liste des demandes réservée aux agents — `GET /api/enrollments`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### Liste des demandes (agent) — `GET /api/enrollments`
- (racine) : 'page' is a required property
- content/0/createdAt : '2026-12-06T16:04:01.59795' is not a 'date-time'
- content/0/updatedAt : '2026-12-06T16:04:01.59795' is not a 'date-time'
- content/1/createdAt : '2026-12-06T16:03:41.080567' is not a 'date-time'
- content/1/updatedAt : '2026-12-06T16:03:41.080567' is not a 'date-time'
- content/2/createdAt : '2026-12-06T16:03:14.711123' is not a 'date-time'
- champs absents du contrat : `(racine).empty`, `(racine).first`, `(racine).last`, `(racine).number`, `(racine).numberOfElements`, `(racine).pageable`, `(racine).size`, `(racine).sort`, `(racine).totalElements`, `(racine).totalPages`

### Demande inexistante — `GET /api/enrollments/{id}`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

