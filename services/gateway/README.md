# API Gateway (lot M1, port 8080)

C'est le point d'entrée unique de la plateforme (cahier §5). L'interface ne parle qu'à elle ; les services ne sont joignables que sur le réseau interne. Elle est construite avec Spring Cloud Gateway (WebFlux), version 2025.0.

## Ce que fait la Gateway

| Règle | Comportement | Preuve |
|---|---|---|
| Routage | `/api/auth/**` → Authentification · `/api/students/**` → Étudiants · `/api/formations/**`, `/api/enrollments/**` → Inscriptions · `/api/payments/**` → Paiements · `/api/results/**` → Résultats · `/api/notifications/**` → Notifications. Les chemins sont transmis sans réécriture | tests d'intégration |
| Jeton (§9, S01) | JWT RS256 vérifié avec la clé publique de l'Authentification (`/.well-known/jwks.json`) : signature, expiration, émetteur `dap417-auth`. Sans jeton valide : **401** `Problem`, et la requête n'atteint pas le service | `s01…` |
| Routes publiques | `POST /api/auth/register`, `POST /api/auth/login`, `GET /api/formations`, `POST /api/payments/callback` (signé HMAC), `/actuator/health`. Un jeton périmé envoyé sur ces routes est ignoré, pour que l'utilisateur puisse se reconnecter | `routesPubliques…` |
| `/internal/` (§7, S04) | **403** `INTERNAL_ROUTE` pour tout chemin qui contient `/internal/`, même avec un jeton ADMIN. Le contrôle a lieu avant l'authentification, sur le chemin décodé (`%69nternal`, `%2569nternal`), sans tenir compte de la casse ni des paramètres `;x=1` | `s04…`, `GatewayUnitTest` |
| En-têtes réservés | `X-Internal-Service-Token` et `X-User-Id` sont retirés de toute requête externe : un client ne peut pas se faire passer pour un service | `jetonValide…` |
| `X-Correlation-Id` (§7.1, §13.4) | Repris s'il est sûr (`[A-Za-z0-9-]{1,64}`), sinon généré. Il est transmis au service, renvoyé au client et écrit dans le journal d'accès : `[id] GET /api/... -> 200 OK (12 ms)` | `identifiantDeCorrelation…` |
| Délai (§10) | Connexion 1 s, réponse **3 s**. Un service lent, arrêté ou non déployé donne un **503** `SERVICE_UNAVAILABLE` qui nomme le service (« Le service Paiements est momentanément indisponible… ») | `serviceTropLent…`, `serviceArrete…`, `serviceNonDeploye…` |
| Erreurs des services | Les 4xx et 5xx des services (409, 422…) sont transmises telles quelles, sans modification | `lesErreursDesServices…` |
| Limite de débit (§9) | **429** `TOO_MANY_REQUESTS` avec l'en-tête `Retry-After`. Deux limites : 20 requêtes/s (rafale 40) par utilisateur connecté, ou par adresse IP sans jeton ; 10 connexions ou créations de compte par minute et par adresse IP, contre les essais de mots de passe en série | `limiteDeDebit…`, `limiteDesConnexions…` |
| CORS (§9) | Seule l'origine de l'interface est autorisée (`CORS_ALLOWED_ORIGINS`) | `corsAutorise…` |
| Santé (BF13) | `GET /api/admin/services/health` (ADMIN) interroge `/actuator/health` de chaque service, 2 s au plus chacun. Réponse toujours 200, avec `UP`/`DOWN` et le temps de réponse | `santeDesServices…` |

La Gateway est une **première barrière**. Chaque service revérifie le jeton, le rôle et l'appartenance des données (cahier §9 : « si la Gateway était contournée, les données resteraient protégées »).

## Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `JWT_JWK_SET_URI` | `http://localhost:8081/.well-known/jwks.json` | Clé publique de l'Authentification |
| `AUTH_SERVICE_URL` … `NOTIFICATION_SERVICE_URL` | `http://localhost:8081` … `:8086` | Adresses internes des services |
| `CORS_ALLOWED_ORIGINS` | `http://localhost:4200` | Origines autorisées (séparées par des virgules) |
| `RATE_LIMIT_RPS`, `RATE_LIMIT_BURST` | `20`, `40` | Limite par utilisateur |
| `RATE_LIMIT_LOGIN_PER_MINUTE` | `10` | Limite de connexion par adresse IP |
| `GATEWAY_TRUST_FORWARDED_FOR` | `false` | `true` derrière Nginx : l'adresse du client est lue dans `X-Forwarded-For` |

**Limite assumée :** les compteurs de débit sont gardés en mémoire. C'est suffisant pour une seule Gateway (le prototype) ; plusieurs instances demanderaient un stockage partagé, Redis par exemple.

## Tests

```powershell
cd services/gateway
mvn -B verify      # 27 tests ; les services sont simulés par WireMock (lent, arrêté, absent du réseau)
```
