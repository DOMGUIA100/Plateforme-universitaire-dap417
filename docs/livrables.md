# Livrables : liste de contrôle et arborescence

Suivi de la liste de contrôle du cahier (§15.3), à compléter par l'équipe avant la remise.

## Liste de contrôle avant remise (§15.3)

| Livrable demandé | Où le trouver | État au 06/12/2026 |
|---|---|---|
| Document de conception (besoins, architecture) | `docs/01-conception.pdf`, la version finale du cahier | À déposer : ajouter les noms des membres, la date, et l'arborescence réelle (ci-dessous) |
| Schémas : architecture, états, séquence | Figures 1 à 4 du cahier ; `docs/schemas/` | À déposer |
| Contrat d'API | [`docs/api/openapi.yaml`](api/openapi.yaml) et ses règles [`docs/api/CONVENTIONS.md`](api/CONVENTIONS.md) | Fait : 41 opérations, Redocly sans erreur |
| Maquettes | [`docs/04-maquettes.md`](04-maquettes.md) : captures réelles en 1280 px et 360 px | Fait pour les écrans M4 ; écrans M2 et M3 à ajouter |
| Application Web fonctionnelle | Dépôt, tag `v1.0.0`, README (`docker compose up`) | Les 7 services (Gateway, Authentification, Étudiants, Inscriptions, Paiements, Résultats, Notifications) tournent dans `docker-compose.yml` et sont vérifiés de bout en bout en RS256 ; plus aucun écran « Bientôt » |
| Rapport de tests | [`docs/05-rapport-tests.md`](05-rapport-tests.md) : tableau, preuves, anomalies, régression | Ouvert : lignes M1 et M4 remplies (S01 à S04 à travers la Gateway 35/35, P01 réussi) ; lignes M3 remplies (U03, A02, A03, A06, R03, F01) ; restent « À FAIRE » les essais d'arrêt réel de conteneur |
| Présentation orale | Section 15.1 ; support de la minute 6:00-7:00 : [`docs/presentation/rapport-de-tests-6-7min.md`](presentation/rapport-de-tests-6-7min.md) | À répéter 2 à 3 fois, chronomètre en main |

## Arborescence : cahier (§13.2) et dépôt réel

Le dépôt a été créé avec des noms de dossiers en français, et le front Angular dans `frontend/front-App`. Plutôt que de déplacer tous les dossiers en fin de projet, il est plus sûr de **mettre à jour le §13.2 du document final** avec l'arborescence réelle :

| Cahier (§13.2) | Dépôt réel | Remarque |
|---|---|---|
| `backend/auth-service/` … `backend/notification-service/` | `services/auth/`, `services/etudiants/`, `services/inscriptions/`, `services/paiements/`, `services/resultats/`, `services/notifications/` | Le code de M2 est rangé dans `services/etudiants/` et `services/inscriptions/` (11/12/2026) |
| `backend/auth-service/` | `services/auth/` | Fait (lot M1, étape 2) : 36 tests, conforme au contrat 14/14 |
| `backend/api-gateway/` | `services/gateway/` | Fait (lot M1, étape 3) : 27 tests, parcours réel à travers la Gateway 22/22 |
| `frontend/src/app/{core, shared, features}` | `frontend/front-App/src/app/{core, shared, features}` | Même organisation interne ; pages M1 Connexion et Création de compte faites (étape 4) |
| `tests-e2e/` | `frontend/front-App/tests-e2e/` | Placé à côté du front pour réutiliser ses dépendances |
| `docs/02-openapi.yaml` | `docs/api/openapi.yaml` | Avec ses conventions, son serveur simulé et ses scripts de vérification |
| `docs/04-maquettes.md`, `docs/05-rapport-tests.md` | identiques | |
| `infra/{postgres/init-schemas.sql, nginx/default.conf}` | `infra/postgres/init-schemas.sql` (avec `test-isolation.ps1`), `infra/nginx/default.conf.template`, `infra/prod/` (secrets, déploiement, retour arrière), `infra/integration/` | Fait (étape 7) : modèle envsubst plutôt que `default.conf`, pour le port HTTPS de la redirection |
| `docker-compose.prod.yml`, `docs/03-securite.md`, `docs/06-deploiement.md` | identiques | Fait (lot M1, étape 7) : HTTPS, seul Nginx publié, images par version, retour arrière vérifié |
| `docker-compose.yml`, `.env.example` | identiques, à la racine | PostgreSQL et MailHog en place ; les services s'y ajoutent à leur arrivée |
| `.github/pull_request_template.md`, `.github/CODEOWNERS` | identiques | CODEOWNERS : identifiants GitHub de M1 et M3 à compléter |
| `tests-perf/` | identique | Fait (lot M1, étape 8) : P01 avec k6, 500 utilisateurs, p95 229 ms, réussi ([`tests/p01-resultats.md`](tests/p01-resultats.md)) |
| `.github/workflows/ci.yml` | identique | Fait (lot M1, étape 6) : services (`mvn -B verify`, matrice automatique), contrat (lint, types à jour), interface (build, unitaires, Playwright), images Docker |

## Points à harmoniser dans le document final

- **Scénario 7 (§10) et RG1** : le cahier annonce un dossier « inchangé » quand Paiements est injoignable. L'analyse des besoins (RG1) et le code de M2 le font passer en **« à vérifier »** (`A_VERIFIER`). Il faut choisir une seule formulation (de préférence celle de RG1, déjà implémentée et testée) et la reporter au §10 et au §12.2 (R01). Voir [`docs/tests/m2-junit.md`](tests/m2-junit.md).
- **Chemins d'API** : le cahier utilise des chemins en français (`/api/inscriptions/moi`, `/api/paiements`) ; le contrat consolidé, aligné sur le code, utilise l'anglais (`/api/enrollments/my`, `/api/payments`). Reporter les chemins du contrat au §7 et au §12.2.

