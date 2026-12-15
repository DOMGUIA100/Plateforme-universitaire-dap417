# Plateforme universitaire intégrée (DAP 417)

Plateforme SOA de l'Université de Douala : inscriptions, paiements et résultats en ligne.
Une API Gateway, 6 services Spring Boot, une base PostgreSQL à schémas isolés et une interface Angular.

## Démarrer la pile

Prérequis : Docker Desktop.

```powershell
Copy-Item .env.example .env        # une seule fois ; .env n'est jamais commité
docker compose up --build
```

| Composant | Adresse | État |
|---|---|---|
| PostgreSQL 16 (6 schémas, 6 utilisateurs) | `localhost:5432` | en place |
| MailHog (e-mails de démonstration) | http://localhost:8025 | en place |
| API Gateway (seul point d'entrée) | http://localhost:8080 | en place : [`services/gateway`](services/gateway/README.md) |
| Service Authentification | réseau interne (et `127.0.0.1:8081` en développement) | en place : [`services/auth`](services/auth/README.md) ; aucun compte de démonstration, premier administrateur par `AUTH_ADMIN_EMAIL` / `AUTH_ADMIN_PASSWORD` |
| Étudiants, Inscriptions (M2) | réseau interne, derrière la Gateway | en place : [`services/etudiants`](services/etudiants), [`services/inscriptions`](services/inscriptions) ; jeton RS256 vérifié par le JWKS ; documentation : [`docs/membre-2`](docs/membre-2/README.md) |
| Paiements, Résultats, Notifications | réseau interne uniquement, derrière la Gateway | ajoutés à `docker-compose.yml` à leur arrivée dans `services/` ; d'ici là, la Gateway répond 503, et les appels internes de M2 vont au simulateur `mock-partners` |
| Interface Angular | `frontend/front-App` : `npm start` (serveur simulé) ou `npm run start:gateway` (pile réelle) | voir son README |

Si un port est déjà pris sur la machine, le changer dans `.env` : `POSTGRES_PORT`, `GATEWAY_PORT`, `AUTH_PORT`, `MAILHOG_UI_PORT`.

### Pile complète en une commande

```powershell
.\infra\integration\start.ps1                 # Gateway, Authentification, Étudiants, Inscriptions, PostgreSQL
cd frontend/front-App ; npm run start:gateway  # interface sur http://localhost:4200
```

Un seul jeton (RS256, `POST /api/auth/login`) sert à tous les services. Détails et vérifications : [`infra/integration/README.md`](infra/integration/README.md). `docker compose up --build` fait la même chose, sans l'attente de démarrage.

### Production (HTTPS)

```powershell
.\infra\prod\init-secrets.ps1              # une fois : certificat, clé JWT, mots de passe tirés au hasard (.env.prod)
.\infra\prod\deploy.ps1 -Tag v1.0.0 -Build # https://localhost ; seul Nginx est publié
.\infra\prod\deploy.ps1 -Rollback          # retour à la version précédente, sans recompiler
```

Procédure complète, journaux et sauvegarde : [`docs/06-deploiement.md`](docs/06-deploiement.md). Mesures de sécurité : [`docs/03-securite.md`](docs/03-securite.md).

### Vérifier l'isolation SQL

```powershell
.\infra\postgres\test-isolation.ps1
```

Le script vérifie que chaque service ne peut ni lire ni écrire dans le schéma d'un autre, ni dans `public`, et qu'un mauvais mot de passe est refusé (25 vérifications).

Les schémas sont créés **au premier démarrage d'un volume vide**. Après une modification de `infra/postgres/init-schemas.sql`, il faut recréer le volume avec `docker compose down -v`, ce qui **efface les données**.

## Arborescence

```
.github/            CI, modèle de PR, CODEOWNERS
services/           gateway, auth, etudiants, inscriptions, paiements, resultats, notifications
frontend/front-App/ interface Angular ; tests-e2e/ (Playwright)
infra/postgres/     init-schemas.sql, test-isolation.ps1
infra/integration/  démarrage de la pile complète (start.ps1) et vérifications
infra/mock-partners/ Paiements et Notifications simulés (WireMock) pour les appels internes de M2
docs/               contrat d'API, maquettes, rapport de tests, livrables
tests-perf/         tests de charge k6 (P01)
```

## Règles de travail (cahier §13.1)

- `main` ne reçoit que des versions étiquetées `vX.Y.Z` ; `develop` intègre les fonctionnalités par PR, avec la CI verte.
- Une branche par sujet, `feature/<membre>-<sujet>`, relue par le binôme. Les corrections `fix/*` citent leur fiche ANO-xxx.
- Aucun secret dans le dépôt : tous passent par `.env` (modèle : `.env.example`).

### Intégration continue

[`.github/workflows/ci.yml`](.github/workflows/ci.yml) tourne sur chaque PR vers `develop` et `main`, et sur chaque poussée vers `develop`, `main` et les branches `membre-*`. Quatre vérifications :

| Tâche | Ce qui est vérifié |
|---|---|
| Service `<nom>` | `mvn -B verify` pour **chaque** dossier de `services/` qui contient un `pom.xml` : un service livré est testé sans toucher au workflow |
| Contrat d'API | lint Redocly de `docs/api/openapi.yaml` ; `api-types.ts` du front régénéré et identique au fichier commité |
| Interface Angular | build de production, tests unitaires, tests de bout en bout et d'accessibilité (ordinateur et téléphone, serveur simulé) |
| Images Docker | `docker-compose.yml` valide, images des services construites |

Les rapports JUnit et le rapport Playwright (captures, traces) sont joints à chaque exécution (« Artifacts »). Pour rendre la CI obligatoire : *Settings → Branches → Branch protection rules* sur `develop` et `main`, cocher « Require status checks to pass » et choisir les tâches ci-dessus.
