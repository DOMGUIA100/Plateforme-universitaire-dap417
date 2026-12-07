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
| Service Authentification | réseau interne (et `127.0.0.1:8081` en développement) | en place : [`services/auth`](services/auth/README.md) ; comptes de test `admin@univ.test` … mot de passe `Demo2026!` |
| Étudiants, Inscriptions, Paiements, Résultats, Notifications | réseau interne uniquement, derrière la Gateway | ajoutés à `docker-compose.yml` à leur arrivée dans `services/` |
| Interface Angular | `frontend/front-App` (`npm start`) | voir son README |

Si un port est déjà pris sur la machine, le changer dans `.env` : `POSTGRES_PORT`, `GATEWAY_PORT`, `AUTH_PORT`, `MAILHOG_UI_PORT`.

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
infra/integration/  pile d'intégration avec les branches des autres membres (lot M4)
docs/               contrat d'API, maquettes, rapport de tests, livrables
tests-perf/         tests de charge k6 (P01)
```

## Règles de travail (cahier §13.1)

- `main` ne reçoit que des versions étiquetées `vX.Y.Z` ; `develop` intègre les fonctionnalités par PR, avec la CI verte.
- Une branche par sujet, `feature/<membre>-<sujet>`, relue par le binôme. Les corrections `fix/*` citent leur fiche ANO-xxx.
- Aucun secret dans le dépôt : tous passent par `.env` (modèle : `.env.example`).
