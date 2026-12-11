# Pile d'intégration de bout en bout (lot M1, étape 5)

Fait tourner l'interface avec **les vrais services déjà livrés**, tous **derrière la Gateway** et avec **un seul jeton** : le JWT RS256 obtenu par `POST /api/auth/login`.

```
interface (ng serve) ──> API Gateway ──> Authentification (M1) ─┐
                         JWT RS256       Étudiants (M2)         ├─> PostgreSQL (1 base, 6 schémas)
                         X-Correlation-Id Inscriptions (M2)     ┘
                                          └─> WireMock (Paiements, Notifications simulés pour les appels internes de M2)
```

| Routes à travers la Gateway | Servies par | État au 07/12/2026 |
|---|---|---|
| `/api/auth/**`, `/api/admin/services/health` | Authentification, Gateway (M1) | réel |
| `/api/students/**` | Étudiants (M2) | réel, jeton RS256 vérifié par le JWKS |
| `/api/formations`, `/api/enrollments/**` | Inscriptions (M2) | réel, jeton RS256 vérifié par le JWKS |
| `/api/payments/**`, `/api/results/**`, `/api/notifications/**` | pas encore livrés (M3, Notifications) | **503** de la Gateway, comme prévu (§10) |

## Lancer

Prérequis : Docker Desktop démarré.

```powershell
.\infra\integration\start.ps1                 # 1. code de M2 + correctif RS256, puis toute la pile
cd frontend/front-App ; npm run start:gateway  # 2. l'interface, http://localhost:4200
```

Se connecter avec un compte de démonstration (mot de passe `Demo2026!`) : `amina.manga@univ.test` (étudiante), `agent.inscriptions@univ.test`, `agent.finances@univ.test`, `agent.scolarite@univ.test`, `admin@univ.test`. En développement, les boutons « Connexion de démonstration » ouvrent ces mêmes comptes.

Arrêter : `.\infra\integration\start.ps1 -Down`. Repartir d'une base vide : `-Down -Purge`.

Connexion lente ou coupée : `.\infra\integration\start.ps1 -NoBuild` redémarre la pile avec les images déjà construites, sans `git fetch` ni téléchargement Maven (environ 50 s au lieu de plusieurs minutes). Il faut avoir lancé `start.ps1` au moins une fois sans cette option. Si la compilation échoue en cours de route (`Could not transfer artifact`, `Failed to read artifact descriptor`), c'est une coupure réseau : relancer, ou utiliser `-NoBuild`.

**Port 8080 déjà pris** : choisir un autre port pour la Gateway et l'indiquer à l'interface.

```powershell
$env:GATEWAY_PORT='8090' ; .\infra\integration\start.ps1
cd frontend/front-App ; $env:GATEWAY_URL='http://localhost:8090' ; npm run start:gateway
```

## Ce que fait le script

1. Il récupère la branche `membre-2` dans `.integration/membre-2`, une copie de travail git ignorée par le dépôt.
2. Il y applique [`patches/membre-2-jwks-rs256.patch`](patches/membre-2-jwks-rs256.patch) : les services de M2 vérifient alors le RS256 par `http://auth-service:8081/.well-known/jwks.json` au lieu du HS256. Si M2 a déjà intégré le correctif, il le signale et passe ; si la branche a trop changé, il prévient.
3. Il lance [`docker-compose.yml`](../../docker-compose.yml) avec la surcharge [`compose.m2.yml`](compose.m2.yml) : les services de M2 utilisent la base, les schémas et les utilisateurs de `infra/postgres/init-schemas.sql`.

## Correctif RS256 pour M2

Le correctif modifie `JwtSecurityConfiguration` et `application.yml` des deux services (38 lignes). Il est **rétrocompatible** : sans `JWT_JWK_SET_URI`, rien ne change (mode HS256, tests de M2 : 15/15 avec le correctif). Pour l'intégrer à la branche `membre-2` :

```powershell
git checkout membre-2
git apply infra/integration/patches/membre-2-jwks-rs256.patch   # fichier à prendre sur la branche membre-4
```

Puis, dans le `docker-compose.yml` de M2 ou dans celui du dépôt : `JWT_JWK_SET_URI: http://auth-service:8081/.well-known/jwks.json`.

## Vérifier

```powershell
# Parcours M2 avec de vrais jetons RS256, puis règles de la Gateway (S04, 503, santé)
python docs/api/scripts/contract_smoke.py --scenario integration --gateway http://localhost:8080 --report docs/tests/conformite-contrat-integration.md
# Interface sur la pile réelle (connexion, création de compte, M2 à travers la Gateway)
cd frontend/front-App ; npm run e2e:real          # REAL_BASE_URL si l'interface n'est pas sur le port 4200
```

Derniers résultats : [`docs/tests/conformite-contrat-integration.md`](../../docs/tests/conformite-contrat-integration.md) et le rapport de tests (`docs/05-rapport-tests.md`). Les écarts de format de M2 restent ceux de [`docs/api/CONVENTIONS.md`](../../docs/api/CONVENTIONS.md) §8 ; le front les convertit en attendant (`legacy-compat.interceptor.ts`).

## Ajouter un service livré (M3, Notifications)

1. Ajouter le service à `docker-compose.yml` (ou à une surcharge comme `compose.m2.yml`) avec le nom déjà attendu par la Gateway : `payment-service:8084`, `result-service:8085`, `notification-service:8086`.
2. Lui donner `JWT_JWK_SET_URI: http://auth-service:8081/.well-known/jwks.json`.
3. Étendre `contract_smoke.py` avec ses routes, puis relancer le contrôle et `npm run e2e:real`.
