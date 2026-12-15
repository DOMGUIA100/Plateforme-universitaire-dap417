# Pile d'intégration de bout en bout (lot M1, étape 5)

Fait tourner l'interface avec **les vrais services déjà livrés**, tous **derrière la Gateway** et avec **un seul jeton** : le JWT RS256 obtenu par `POST /api/auth/login`.

```
interface (ng serve) ──> API Gateway ──> Authentification (M1) ─┐
                         JWT RS256       Étudiants (M2)         ├─> PostgreSQL (1 base, 6 schémas)
                         X-Correlation-Id Inscriptions (M2)     │
                                          Notifications (M1)     ┘──> MailHog (e-mails, http://localhost:8025)
                                          └─> mock-partners : Paiements simulé
                                              pour les appels internes de M2 (infra/mock-partners)
```

| Routes à travers la Gateway | Servies par | État au 11/12/2026 |
|---|---|---|
| `/api/auth/**`, `/api/admin/services/health` | Authentification, Gateway (M1) | réel |
| `/api/students/**` | Étudiants (M2) | réel, jeton RS256 vérifié par le JWKS |
| `/api/formations`, `/api/enrollments/**` | Inscriptions (M2) | réel, jeton RS256 vérifié par le JWKS |
| `/api/notifications/**` | Notifications (M1) | réel : notifications, compteur, lecture ; e-mails dans MailHog |
| `/api/payments/**`, `/api/results/**` | pas encore livrés (M3) | **503** de la Gateway, comme prévu (§10) |

## Lancer

Prérequis : Docker Desktop démarré.

```powershell
.\infra\integration\start.ps1                 # 1. toute la pile (docker-compose.yml)
cd frontend/front-App ; npm run start:gateway  # 2. l'interface, http://localhost:4200
```

Il n'y a pas de compte de démonstration. Définir `AUTH_ADMIN_EMAIL` et `AUTH_ADMIN_PASSWORD` (fichier `.env`) avant le premier démarrage : le service crée cet administrateur. Les étudiants s'inscrivent depuis la page « Créer un compte » ; l'administrateur donne les rôles d'agent dans « Comptes et rôles ». Les e2e sur la vraie pile demandent `REAL_ADMIN_EMAIL` et `REAL_ADMIN_PASSWORD`.

Arrêter : `.\infra\integration\start.ps1 -Down`. Repartir d'une base vide : `-Down -Purge`.

Connexion lente ou coupée : `.\infra\integration\start.ps1 -NoBuild` redémarre la pile avec les images déjà construites, sans téléchargement Maven (environ 50 s au lieu de plusieurs minutes). Il faut avoir lancé `start.ps1` au moins une fois sans cette option. Si la compilation échoue en cours de route (`Could not transfer artifact`, `Failed to read artifact descriptor`), c'est une coupure réseau : relancer, ou utiliser `-NoBuild`.

**Port 8080 déjà pris** : choisir un autre port pour la Gateway et l'indiquer à l'interface.

```powershell
$env:GATEWAY_PORT='8090' ; .\infra\integration\start.ps1
cd frontend/front-App ; $env:GATEWAY_URL='http://localhost:8090' ; npm run start:gateway
```

## Ce que fait le script

Il lance [`docker-compose.yml`](../../docker-compose.yml), qui contient tous les services livrés : les services de M2 utilisent la base, les schémas et les utilisateurs de `infra/postgres/init-schemas.sql`, et vérifient le jeton RS256 par `http://auth-service:8081/.well-known/jwks.json` (émetteur `dap417-auth`). Il attend ensuite que la Gateway et les services de M2 répondent.

Inscriptions interroge le vrai service Paiements (`payment-service:8084`). L'opérateur de paiement y est simulé (cahier §7.4) : avec des frais de 50000 le paiement est confirmé, 50001 refusé, 50002 lent, 50003 en panne (503), 50004 rappelé deux fois.

Pour une démonstration de panne de Paiements, le simulateur `mock-partners` peut le remplacer ([`infra/mock-partners/mappings`](../mock-partners/mappings)) : `PAYMENT_PARTNER_URL=http://mock-partners:8080` et `DEMO_PAYMENT_MODE` = `CONFIRME`, `EN_ATTENTE`, `DOWN` (503) ou `SLOW` (4,5 s, au-delà du délai de 1 s d'Inscriptions).

## Vérifier

```powershell
# Parcours M2 avec de vrais jetons RS256, puis règles de la Gateway (S04, 503, santé)
python docs/api/scripts/contract_smoke.py --scenario integration --gateway http://localhost:8080 --report docs/tests/conformite-contrat-integration.md
# Interface sur la pile réelle (connexion, création de compte, M2 à travers la Gateway)
cd frontend/front-App ; npm run e2e:real          # REAL_BASE_URL si l'interface n'est pas sur le port 4200
```

Derniers résultats : [`docs/tests/conformite-contrat-integration.md`](../../docs/tests/conformite-contrat-integration.md), le rapport de tests (`docs/05-rapport-tests.md`) et celui de M2 ([`docs/membre-2/rapport-tests.md`](../../docs/membre-2/rapport-tests.md)).

## Ajouter un service livré (M3)

1. Ajouter le service à `docker-compose.yml` avec le nom déjà attendu par la Gateway : `payment-service:8084`, `result-service:8085`, `notification-service:8086`. Pour que M2 l'appelle à la place du simulateur : `PAYMENT_PARTNER_URL=http://payment-service:8084` ou `NOTIFICATION_PARTNER_URL=http://notification-service:8086`.
2. Lui donner `JWT_JWK_SET_URI: http://auth-service:8081/.well-known/jwks.json`.
3. Étendre `contract_smoke.py` avec ses routes, puis relancer le contrôle et `npm run e2e:real`.
