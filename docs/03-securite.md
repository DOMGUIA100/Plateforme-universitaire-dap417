# Sécurité de la plateforme

Ce document répond aux exigences N1 à N4 du cahier des besoins. Pour chaque mesure, il indique où elle est mise en œuvre et quel test la vérifie. Les identifiants de test (S01, S02…) renvoient au [rapport de tests](05-rapport-tests.md).

## 1. Chemin d'une requête en production

```
navigateur ──HTTPS──> Nginx ──> API Gateway ──> service (Authentification, Étudiants, Inscriptions…) ──> son schéma PostgreSQL
            TLS 1.2/1.3   en-têtes      JWT RS256, rôles,          contrôle des droits sur la donnée       utilisateur SQL dédié
            HTTP → 301    de sécurité   /internal/ bloqué,         (RG3), validation (N3)
                                        limite de débit
```

Seul Nginx est publié sur la machine (ports 80 et 443, [`docker-compose.prod.yml`](../docker-compose.prod.yml)). La Gateway, les services et la base ne sont joignables que sur le réseau interne de Docker.

## 2. Mesures par exigence

### N1 : accès aux seules données autorisées

| Mesure | Où | Vérifié par |
|---|---|---|
| Tout appel à `/api/**`, sauf les routes publiques (connexion, création de compte, catalogue, callback de paiement), exige un JWT valide, sinon **401** | Gateway : `SecurityConfig` | S01-GW, S01-AUTH |
| Contrôle des rôles à l'entrée : `/api/admin/**` réservé à `ADMIN`, sinon **403** | Gateway : `SecurityConfig` | S02 (santé des services refusée à un étudiant) |
| Contrôle des droits sur la donnée dans chaque service : un étudiant ne voit que son dossier (RG3), seul un agent décide | Services, par `sub` et `role` du jeton | S02, S03 (100 % des cas refusés en 403) |
| Les en-têtes d'identité (`X-User-Id`) et le jeton interne envoyés par un client sont **retirés** par la Gateway | Gateway : `CorrelationIdFilter` | `GatewayIntegrationTest` |

### N2 : authentification et échanges sécurisés

| Mesure | Où | Vérifié par |
|---|---|---|
| **HTTPS** : TLS 1.2 et 1.3 seulement, HTTP redirigé en 301, HSTS d'un an | [`infra/nginx/default.conf.template`](../infra/nginx/default.conf.template) | Déploiement (§ 3 de [06-deploiement.md](06-deploiement.md)) |
| Mots de passe **hachés** par BCrypt (coût 10, sel par compte), limités à 72 octets ; jamais journalisés ni renvoyés | Authentification : `UserService` | `AuthApiIntegrationTest` |
| Jetons **à durée limitée** : JWT de 15 minutes, signés en **RS256** ; la clé privée n'existe que dans le service Authentification | Authentification : `TokenService`, `RsaKeyProvider` | S01-AUTH (jeton expiré, autre clé, HS256, rôle modifié, autre émetteur) |
| Les autres services ne vérifient qu'avec la **clé publique** (`/.well-known/jwks.json`) et contrôlent l'émetteur `dap417-auth` | Gateway ; services Étudiants et Inscriptions (`JwtSecurityConfiguration` : RS256 seul, sans mode démo ni clé partagée) | S01-INT (ancien jeton HS256 refusé) |
| **Appels entre services authentifiés** : routes `/internal/**` protégées par `X-Internal-Service-Token`, et **bloquées à la Gateway** (403), même déguisées (`%69nternal`, casse, `;`) | Gateway : `InternalPathFilter` ; services | S04 |
| Comparaison en temps constant à la connexion : une adresse inconnue coûte le même calcul BCrypt qu'un mauvais mot de passe, et le message est le même | Authentification : `UserService` | Même message : `AuthApiIntegrationTest` ; même calcul : relecture du code |

### N3 : validation des données côté serveur

| Mesure | Où | Vérifié par |
|---|---|---|
| Chaque entrée est contrôlée par le service (format, type, taille) ; un refus renvoie **422** avec la liste des champs (`errors`) | Bean Validation dans les DTO de chaque service | N3 (`contract_smoke.py`) |
| Le contrôle dans le navigateur n'est qu'un confort : les tests appellent l'API directement, sans l'interface | — | `contract_smoke.py`, tests JUnit |
| Taille des pièces justificatives limitée : 5 Mo par fichier, 6 Mo par requête (Nginx et service Étudiants) | `client_max_body_size`, `spring.servlet.multipart` | — |

### N4 : erreurs sans fuite, traçabilité

| Mesure | Où | Vérifié par |
|---|---|---|
| Format d'erreur unique `application/problem+json`, sans trace technique (`include-stacktrace: never`) ; une erreur inattendue donne un message générique et une **référence** à communiquer | Gestionnaires d'erreurs de chaque service et de la Gateway | Tests unitaires du front (`toUserError`), contrôle de contrat |
| Service arrêté ou trop lent : **503** au format `Problem` qui nomme le service, jamais une erreur 500 brute | Gateway : `GatewayErrorHandler` | « Service non déployé : 503 » |
| **Identifiant de corrélation** `X-Correlation-Id` : fixé par Nginx (ou par le client), gardé par la Gateway, transmis aux services, renvoyé dans les erreurs | Nginx, Gateway, services | `req-…` retrouvé dans les journaux de Nginx et de la Gateway (§ 5 de [06-deploiement.md](06-deploiement.md)) |
| **Journal des opérations sensibles** (RG5 : qui, quoi, quand) : changements de rôle en base (`role_changes`), connexions refusées et créations de compte dans les journaux | Authentification ; services de M2 (historique des décisions) | `AuthApiIntegrationTest` |

## 3. Défense en profondeur

| Mesure | Détail |
|---|---|
| Limite de débit | 20 requêtes/s par utilisateur (ou par adresse sans jeton), 10 tentatives de connexion par minute et par adresse ; au-delà **429** avec `Retry-After`. Derrière Nginx, l'adresse vient de `X-Forwarded-For`, que Nginx **écrase** : un client ne peut pas la falsifier |
| Isolation SQL | Une base, 6 schémas, 6 utilisateurs : chaque service ne lit ni n'écrit que son schéma (25 vérifications, `infra/postgres/test-isolation.ps1`) |
| Mot de passe oublié | Lien à usage unique valable 30 min, jeton aléatoire de 256 bits dont seul le haché SHA-256 est stocké ; une nouvelle demande annule les précédents ; réponse 202 identique que l'adresse ait un compte ou non ; limité comme la connexion (10 par minute et par adresse IP) |
| Changement du mot de passe | Ancien mot de passe exigé ; nouveau haché BCrypt |
| En-têtes du navigateur | `Content-Security-Policy` (scripts du site seulement, aucun script en ligne), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Referrer-Policy`, `Permissions-Policy` |
| CORS | Une seule origine autorisée par la Gateway : l'adresse publique de l'interface (`PUBLIC_ORIGIN`) |
| Conteneurs | Services lancés avec un utilisateur sans privilèges (uid 10001) ; seul Nginx est publié |
| Secrets | Aucun dans le dépôt. Développement : valeurs connues dans `.env.example`. Production : `infra/prod/init-secrets.ps1` tire au hasard les mots de passe et la clé JWT, dans `.env.prod` et `infra/prod/secrets/` (ignorés par git) |
| Interface | Le panneau « Connexion de démonstration » n'est jamais affiché en production ; un 401 termine la session et renvoie à la connexion ; une adresse de retour n'est suivie que si elle reste sur le site |

## 4. Résultats des tests de sécurité

Joués le 07/12/2026 à travers la Gateway, sur la pile complète (Authentification et services de M2, vrais jetons RS256) : [`tests/securite-S01-S04.md`](tests/securite-S01-S04.md), rejouables avec `contract_smoke.py --scenario security`.

| Test | Cas | Résultat |
|---|---|---|
| S01 : jeton absent ou falsifié | 9 cas : sans jeton, illisible, schéma Basic, `alg: none`, RS256 signé par une autre clé avec le vrai `kid`, HS256 de développement, vrai jeton dont le rôle, l'expiration ou l'identité est modifié | **401** dans les 9 cas ; le vrai jeton intact est accepté |
| S02 : rôle insuffisant | 6 cas, dont un étudiant qui se donne le rôle ADMIN ou valide sa propre demande | **403** dans les 6 cas ; rôle resté `STUDENT` |
| S03 : données d'un autre étudiant (RG3) | profil et demande | **403** dans les 2 cas |
| S04 : route interne appelée de l'extérieur | 9 écritures du chemin (`%69nternal`, `%2569nternal`, `INTERNAL`, `internal;x=1`, `x/../internal`, `//internal`…), avec ou sans jeton, avec un jeton interne deviné | **403** dans les 9 cas |

Bilan : **35 comportements corrects sur 35**. Le seul écart relevé est de format : les services de M2 répondent avec leur ancien format d'erreur (écart M2-1, [`api/CONVENTIONS.md`](api/CONVENTIONS.md) §8).

## 5. Limites connues du prototype

| Limite | Conséquence | Suite possible |
|---|---|---|
| Certificat auto-signé | Le navigateur affiche un avertissement | Certificat d'une autorité (Let's Encrypt) pour un nom public : remplacer `tls.crt` et `tls.key` |
| Pas de révocation des jetons | Après une déconnexion ou un changement de rôle, l'ancien jeton reste valable jusqu'à 15 minutes | Liste de révocation (`jti`) ou jetons plus courts avec renouvellement |
| Jeton dans `sessionStorage` | Lisible par un script injecté ; la CSP stricte limite ce risque | Cookie `HttpOnly` posé par la Gateway |
| `img-src blob:` et `frame-src blob:` | Aperçu des pièces par l'agent : le fichier, lu avec le jeton, est affiché depuis une adresse `blob:` créée par la page ; aucune origine extérieure n'est autorisée | Aperçu rendu côté serveur (miniature) |
| `style-src 'unsafe-inline'` | Nécessaire aux styles des composants Angular ; ne permet pas d'exécuter du script | Nonce CSP (`ngCspNonce`) injecté par Nginx |
| Limite de débit en mémoire | Valable pour une seule instance de Gateway | Stockage partagé (Redis) si plusieurs instances |
| Comptes de démonstration actifs en production (soutenance) | Mot de passe tiré au hasard, connu de l'équipe seulement | `AUTH_DEMO_ACCOUNTS=false` une fois de vrais administrateurs créés |
