# Déploiement, journaux et retour arrière

Ce document décrit comment mettre la plateforme en service sur une machine avec Docker, la vérifier, lire ses journaux et revenir à la version précédente en cas de problème. Les scripts sont dans [`infra/prod/`](../infra/prod/). Ils fonctionnent sous Windows (PowerShell 5.1 ou 7) ; sous Linux, les mêmes commandes `docker compose` s'appliquent.

## 1. Ce qui tourne en production

| Conteneur | Image | Publié sur la machine |
|---|---|---|
| `web` : Nginx, interface Angular, HTTPS | `dap417/frontend:<version>` | **80** (redirigé vers HTTPS) et **443** |
| `api-gateway` | `dap417/api-gateway:<version>` | non (réseau interne) |
| `auth-service` | `dap417/auth-service:<version>` | non |
| `student-service`, `enrollment-service` | `dap417/student-service:<version>`, `dap417/enrollment-service:<version>` | non |
| `notification-service` : notifications et e-mails (SMTP : `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`, `MAIL_PASSWORD`, `MAIL_FROM` dans `.env.prod`) | `dap417/notification-service:<version>` | non |
| `payment-service` : paiements, opérateur simulé, rappels signés HMAC (`PAYMENT_CALLBACK_SECRET` dans `.env.prod`) | `dap417/payment-service:<version>` | non |
| `result-service` : notes, import CSV, publication | `dap417/result-service:<version>` | non |
| `mock-partners` : partenaires simulés, pour les démonstrations de panne seulement (`PAYMENT_PARTNER_URL`) | `wiremock/wiremock:3.13.1` | non |
| `postgres` : une base, 6 schémas | `postgres:16` | non |

Fichiers : [`docker-compose.yml`](../docker-compose.yml) + [`docker-compose.prod.yml`](../docker-compose.prod.yml) (projet Docker `dap417-prod`, distinct de la pile de développement). Configuration Nginx : [`infra/nginx/default.conf.template`](../infra/nginx/default.conf.template). Mesures de sécurité : [03-securite.md](03-securite.md).

## 2. Première installation

Prérequis : Docker Desktop (ou Docker Engine avec Compose 2.24 ou plus), git, ports 80 et 443 libres.

```powershell
git clone https://github.com/DOMGUIA100/Plateforme-universitaire-dap417.git ; cd Plateforme-universitaire-dap417
git checkout v1.0.0                       # la version à mettre en service
.\infra\prod\init-secrets.ps1             # une seule fois
```

`init-secrets.ps1` crée, sans rien installer (OpenSSL tourne dans un conteneur) :

| Fichier (jamais commité) | Contenu |
|---|---|
| `infra/prod/secrets/tls.crt`, `tls.key` | Certificat HTTPS auto-signé, 365 jours, pour `localhost` ou le nom donné par `-HostName` |
| `infra/prod/secrets/jwt-private-key.pem` | Clé RSA 2048 qui signe les JWT : fixe, les sessions survivent au redémarrage |
| `.env.prod` | Mots de passe des 6 utilisateurs PostgreSQL, jeton des appels internes, secret du callback de paiement, mot de passe des comptes de démonstration : tous tirés au hasard. Le script affiche ce dernier une fois |

Ports 80 ou 443 déjà pris : `.\infra\prod\init-secrets.ps1 -HttpsPort 8443 -HttpPort 8088`. Nom public : `-HostName dap417.univ-douala.cm`. Pour un vrai nom public, remplacer `tls.crt` et `tls.key` par un certificat d'autorité.

## 3. Déployer une version

```powershell
.\infra\prod\deploy.ps1 -Tag v1.0.0 -Build
```

Le script :
1. construit les images de la version, toutes étiquetées `v1.0.0` (option `-Build`) ;
2. vérifie que toutes les images de la version existent : sans `-Build`, il ne compile jamais en silence ;
3. lance les conteneurs et attend qu'ils soient en bonne santé (`docker compose up --wait`) ;
4. vérifie la chaîne complète : `https://localhost/connexion` répond 200, et `POST /api/auth/login` vide répond 422, preuve que Nginx, la Gateway et le service Authentification se parlent ;
5. note la version dans `infra/prod/deployments.log` (date et étiquette).

Les services de M2 font partie de `docker-compose.yml` : ils sont construits et déployés avec les autres, sans option.

État : `.\infra\prod\deploy.ps1 -Status` (version en service, conteneurs, historique). Arrêt : `-Down` (les données restent dans le volume).

### Vérifications manuelles

```powershell
curl.exe -kI http://localhost/                   # 301 vers https://localhost:443/
curl.exe -kI https://localhost/connexion         # 200, en-têtes Strict-Transport-Security, Content-Security-Policy…
curl.exe -k https://localhost/api/formations     # à travers la Gateway (503 si Inscriptions n'est pas déployé)
```

## 4. Retour arrière (cahier §13.4)

Une version qui pose problème se remplace par la précédente **sans recompiler** : ses images sont toujours sur la machine.

```powershell
.\infra\prod\deploy.ps1 -Rollback        # revient à la version déployée avant la version actuelle
.\infra\prod\deploy.ps1 -Tag v0.9.0      # ou vers une version précise déjà construite
```

- Durée : le temps de redémarrer les conteneurs (50 s mesurées de v1.0.1 à v1.0.0 le 07/12/2026), avec la même vérification de bout en bout qu'un déploiement.
- Les **données sont conservées** (volume PostgreSQL). Si la version retirée avait appliqué une migration Flyway, l'ancienne version la trouve en base. Règle de l'équipe : une migration ne fait qu'ajouter (tables, colonnes facultatives), pour que ce retour reste possible. Une migration destructrice demande une sauvegarde avant le déploiement (§ 6).
- L'interface aussi revient en arrière : `index.html` n'est jamais mis en cache (`Cache-Control: no-cache`), les fichiers de chaque version ont des noms uniques.

Garder les images des versions précédentes : ne pas lancer `docker image prune -a` sur le serveur. Pour les conserver ailleurs : `docker save dap417/auth-service:v1.0.0 … -o dap417-v1.0.0.tar`, puis `docker load -i` sur le serveur.

## 5. Journaux corrélés

Chaque requête porte un identifiant `X-Correlation-Id`. Nginx le crée (ou garde celui du client), la Gateway le transmet aux services et le renvoie dans la réponse et dans les erreurs (`correlationId`). Un utilisateur qui signale un problème donne la **référence** affichée par l'interface ; on la retrouve partout :

```powershell
docker compose -p dap417-prod --env-file .env.prod -f docker-compose.yml -f docker-compose.prod.yml `
  logs web api-gateway auth-service | Select-String 'req-9f82a1c4'
```

| Journal | Exemple de ligne |
|---|---|
| Nginx | `172.18.0.1 [07/Dec/2026:10:12:03 +0000] "POST /api/auth/login HTTP/2.0" 401 … corr=req-9f82a1c4 upstream=401` |
| Gateway | `[req-9f82a1c4] POST /api/auth/login -> 401 UNAUTHORIZED (48 ms)` |
| Service | ligne de l'opération, avec le même identifiant |

Les journaux sont limités à 5 fichiers de 10 Mo par conteneur (rotation de Docker).

## 6. Sauvegarde et restauration de la base

```powershell
docker exec dap417-prod-postgres-1 pg_dump -U postgres -d university_db -Fc -f /tmp/backup.dump
docker cp dap417-prod-postgres-1:/tmp/backup.dump .\backup-$(Get-Date -Format yyyyMMdd-HHmm).dump
# restauration : docker cp vers le conteneur, puis pg_restore -U postgres -d university_db --clean /tmp/backup.dump
```

À faire avant chaque déploiement qui modifie la base.

## 7. Dépannage

| Symptôme | Cause probable | Solution |
|---|---|---|
| `.env.prod absent` | Secrets pas créés | `.\infra\prod\init-secrets.ps1` |
| `Images absentes pour vX.Y.Z` | Version jamais construite sur cette machine | `-Build`, ou `docker load` des images sauvegardées |
| `auth-service` ne démarre pas, erreur de connexion à la base | Volume créé avec d'autres mots de passe (`.env.prod` régénéré) | Remettre l'ancien `.env.prod`, ou repartir d'une base vide : `docker compose -p dap417-prod … down -v` (**efface les données**) |
| Avertissement de certificat dans le navigateur | Certificat auto-signé | Normal pour le prototype ; certificat d'autorité pour un nom public |
| `port is already allocated` | 80 ou 443 déjà pris | `init-secrets.ps1 -Force -HttpsPort 8443 -HttpPort 8088` sur une base neuve, ou modifier `HTTP_PORT`/`HTTPS_PORT` et `PUBLIC_ORIGIN` dans `.env.prod` |
