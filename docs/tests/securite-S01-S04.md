# Conformité des services réels au contrat

Exécuté le 07/12/2026 à 10:40 avec `docs/api/scripts/contract_smoke.py`.

| Service | Cas | Appel | Attendu | Reçu | Verdict |
|---|---|---|---|---|---|
| auth | Compte étudiant (service Authentification) | `POST /api/auth/register` | 201 | 201 | conforme |
| auth | Compte 2e étudiant (service Authentification) | `POST /api/auth/register` | 201 | 201 | conforme |
| auth | Connexion de l'agent des inscriptions (démonstration) | `POST /api/auth/login` | 200 | 200 | conforme |
| auth | Connexion administrateur | `POST /api/auth/login` | 200 | 200 | conforme |
| students | Profil de l'étudiant A | `POST /api/students/profile` | 201 | 201 | conforme |
| enrollments | Demande de l'étudiant A | `POST /api/enrollments` | 201 | 201 | code correct, **format en écart** |
| enrollments | [S01] Sans jeton | `GET /api/enrollments/my` | 401 | 401 | conforme |
| enrollments | [S01] Jeton illisible | `GET /api/enrollments/my` | 401 | 401 | conforme |
| enrollments | [S01] Autre schéma d'authentification (Basic) | `GET /api/enrollments/my` | 401 | 401 | conforme |
| enrollments | [S01] Jeton « alg: none » sans signature | `GET /api/enrollments/my` | 401 | 401 | conforme |
| enrollments | [S01] Jeton RS256 signé par une autre clé (même kid) | `GET /api/enrollments/my` | 401 | 401 | conforme |
| enrollments | [S01] Jeton HS256 de développement | `GET /api/enrollments/my` | 401 | 401 | conforme |
| gateway | [S01] Vrai jeton dont le rôle est changé en ADMIN | `GET /api/admin/services/health` | 401 | 401 | conforme |
| enrollments | [S01] Vrai jeton dont l'expiration est repoussée | `GET /api/enrollments/my` | 401 | 401 | conforme |
| students | [S01] Vrai jeton dont l'identité est changée (sub de B) | `GET /api/students/me` | 401 | 401 | conforme |
| enrollments | Témoin : vrai jeton intact accepté | `GET /api/enrollments/my` | 200 | 200 | code correct, **format en écart** |
| gateway | [S02] Étudiant : santé des services (ADMIN) | `GET /api/admin/services/health` | 403 | 403 | conforme |
| gateway | [S02] Agent des inscriptions : santé des services (ADMIN) | `GET /api/admin/services/health` | 403 | 403 | conforme |
| auth | [S02] Étudiant : liste des comptes | `GET /api/auth/users` | 403 | 403 | conforme |
| auth | [S02] Étudiant qui se donne le rôle ADMIN | `PATCH /api/auth/users/{userId}/role` | 403 | 403 | conforme |
| auth | [S02] … son rôle est resté STUDENT | `GET /api/auth/me` | 200 | 200 | conforme |
| enrollments | [S02] Étudiant : liste de toutes les demandes | `GET /api/enrollments` | 403 | 403 | code correct, **format en écart** |
| enrollments | [S02] Étudiant qui valide sa propre demande | `PATCH /api/enrollments/{id}/decide` | 403 | 403 | code correct, **format en écart** |
| students | [S03] Étudiant B : profil de A | `GET /api/students/{userId}` | 403 | 403 | code correct, **format en écart** |
| enrollments | [S03] Étudiant B : demande de A | `GET /api/enrollments/{id}` | 403 | 403 | code correct, **format en écart** |
| enrollments | Témoin : étudiant A, sa propre demande | `GET /api/enrollments/{id}` | 200 | 200 | code correct, **format en écart** |
| students | [S04] Route interne, jeton ADMIN | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, sans jeton | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, avec un X-Internal-Service-Token deviné | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, encodé (%69nternal) | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, doublement encodé (%2569nternal) | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, en majuscules (INTERNAL) | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, avec un paramètre de chemin (internal;x=1) | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, par un détour (x/../internal) | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |
| students | [S04] Route interne, barre oblique doublée (//internal) | `GET /api/students/internal/{userId}/dossier-summary` | 403 | 403 | conforme |

**Comportement (code HTTP et règle métier) : 35 appels corrects sur 35.**  
**Conformité complète (code et format) : 28 sur 35.**

## Écarts constatés

### Demande de l'étudiant A — `POST /api/enrollments`
- createdAt : '2026-12-07T09:40:09.081877661' is not a 'date-time'
- updatedAt : '2026-12-07T09:40:09.081877661' is not a 'date-time'

### Témoin : vrai jeton intact accepté — `GET /api/enrollments/my`
- (racine) : 'page' is a required property
- content/0/createdAt : '2026-12-07T09:40:09.081878' is not a 'date-time'
- content/0/updatedAt : '2026-12-07T09:40:09.081878' is not a 'date-time'
- champs absents du contrat : `(racine).empty`, `(racine).first`, `(racine).last`, `(racine).number`, `(racine).numberOfElements`, `(racine).pageable`, `(racine).size`, `(racine).sort`, `(racine).totalElements`, `(racine).totalPages`

### [S02] Étudiant : liste de toutes les demandes — `GET /api/enrollments`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [S02] Étudiant qui valide sa propre demande — `PATCH /api/enrollments/{id}/decide`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [S03] Étudiant B : profil de A — `GET /api/students/{userId}`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### [S03] Étudiant B : demande de A — `GET /api/enrollments/{id}`
- (racine) : 'title' is a required property
- (racine) : 'detail' is a required property
- (racine) : 'errors' is a required property
- champs absents du contrat : `(racine).error`, `(racine).fieldErrors`, `(racine).message`, `(racine).timestamp`

### Témoin : étudiant A, sa propre demande — `GET /api/enrollments/{id}`
- createdAt : '2026-12-07T09:40:09.081878' is not a 'date-time'
- updatedAt : '2026-12-07T09:40:09.081878' is not a 'date-time'

