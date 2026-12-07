# Conformité des services réels au contrat

Exécuté le 07/12/2026 à 08:05 avec `docs/api/scripts/contract_smoke.py`.

| Service | Cas | Appel | Attendu | Reçu | Verdict |
|---|---|---|---|---|---|
| auth | [BF1] Création de compte | `POST /api/auth/register` | 201 | 201 | conforme |
| auth | [BF1] Adresse déjà utilisée | `POST /api/auth/register` | 409 | 409 | conforme |
| auth | [BF1] Champs invalides | `POST /api/auth/register` | 422 | 422 | conforme |
| auth | [BF1] Connexion | `POST /api/auth/login` | 200 | 200 | conforme |
| auth | [S01] Mauvais mot de passe | `POST /api/auth/login` | 401 | 401 | conforme |
| auth | Utilisateur connecté | `GET /api/auth/me` | 200 | 200 | conforme |
| auth | [S01] Sans jeton | `GET /api/auth/me` | 401 | 401 | conforme |
| auth | [S01] Jeton HS256 de développement refusé | `GET /api/auth/me` | 401 | 401 | conforme |
| auth | [S02] Étudiant qui liste les comptes | `GET /api/auth/users` | 403 | 403 | conforme |
| auth | Connexion administrateur (compte de démonstration) | `POST /api/auth/login` | 200 | 200 | conforme |
| auth | [BF13] Liste des comptes | `GET /api/auth/users` | 200 | 200 | conforme |
| auth | [BF13/RG5] Changement de rôle | `PATCH /api/auth/users/{userId}/role` | 200 | 200 | conforme |
| auth | [BF13] Propre rôle de l'administrateur | `PATCH /api/auth/users/{userId}/role` | 422 | 422 | conforme |
| auth | [BF13] Compte inconnu | `PATCH /api/auth/users/{userId}/role` | 404 | 404 | conforme |
| auth | Connexion administrateur | `POST /api/auth/login` | 200 | 200 | conforme |
| auth | Connexion étudiante | `POST /api/auth/login` | 200 | 200 | conforme |
| payments | [S04] Route interne appelée de l'extérieur, jeton ADMIN | `GET /api/payments/internal/by-enrollment/{enrollmentId}` | 403 | 403 | conforme |
| payments | [S04] Route interne déguisée (%69nternal), sans jeton | `GET /api/payments/internal/by-enrollment/{enrollmentId}` | 403 | 403 | conforme |
| payments | [§10] Service non déployé : 503 et non 500 | `GET /api/payments/my` | 503 | 503 | conforme |
| gateway | [BF13] Santé des services (ADMIN) | `GET /api/admin/services/health` | 200 | 200 | conforme |
| gateway | [S02] Santé des services refusée à un étudiant | `GET /api/admin/services/health` | 403 | 403 | conforme |
| gateway | [S01] Santé des services sans jeton | `GET /api/admin/services/health` | 401 | 401 | conforme |

**Comportement (code HTTP et règle métier) : 22 appels corrects sur 22.**  
**Conformité complète (code et format) : 22 sur 22.**

