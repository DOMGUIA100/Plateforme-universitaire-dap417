# Service Authentification (lot M1, port 8081)

Comptes, mots de passe BCrypt, rôles, émission du JWT (cahier §5 et §9). Contrat : tag `Auth` de [`docs/api/openapi.yaml`](../../docs/api/openapi.yaml).

| Route | Accès | Réponses |
|---|---|---|
| `POST /api/auth/register` | public | 201 + JWT (rôle toujours `STUDENT`) · 409 `EMAIL_ALREADY_USED` · 422 `VALIDATION_ERROR` |
| `POST /api/auth/login` | public | 200 `{accessToken, tokenType, expiresIn, role, userId}` · 401 `BAD_CREDENTIALS` · 422 |
| `GET /api/auth/me` | connecté | 200 · 401 |
| `GET /api/auth/users?page&size&role&q` | ADMIN | 200 (page) · 401 · 403 · 422 |
| `PATCH /api/auth/users/{userId}/role` | ADMIN | 200 · 401 · 403 · 404 `USER_NOT_FOUND` · 422 `CANNOT_CHANGE_OWN_ROLE` |
| `GET /.well-known/jwks.json` | réseau interne | clé publique de vérification (JWK Set) |
| `GET /actuator/health` | réseau interne | santé (utilisée par Docker et la Gateway) |

## Sécurité

- **Mots de passe :** hachés avec BCrypt. Le mot de passe fait de 8 caractères à 72 octets, la limite de BCrypt. Il n'est jamais écrit dans les journaux.
- **Jeton :** JWT **RS256 de 15 min**. Il contient `sub` (UUID du compte), `email`, `role`, `name`, `iss = dap417-auth`, `iat`, `exp` et `jti`.
  - Seul ce service détient la clé privée. La Gateway et les autres services vérifient les jetons avec la clé publique (`/.well-known/jwks.json`) : aucun secret n'est partagé.
  - Un jeton HS256, expiré, signé par une autre clé, modifié ou venant d'un autre émetteur est refusé (401).
- **Refus de connexion :** même message et même coût de calcul, que l'adresse soit inconnue ou le mot de passe faux. On ne peut donc pas savoir quels comptes existent.
- **Rôles :**
  - l'inscription crée toujours un compte `STUDENT`, même si le corps de la requête contient un champ `role` ;
  - seul un ADMIN change un rôle, et jamais le sien ;
  - chaque changement est **tracé** dans `role_changes` (RG5) : qui, quand, rôle avant et après, identifiant de corrélation ;
  - un changement de rôle prend effet au jeton suivant, donc au plus tard 15 min après (limite assumée, cahier §9).
- **Erreurs :** au format `Problem` du contrat (`title` en code stable, `detail` en français, `errors` par champ, `correlationId`). Elles ne contiennent jamais de trace technique.
- **Journaux :** chaque ligne porte le `X-Correlation-Id` reçu de la Gateway, ou un identifiant créé ici si l'appel arrive directement.

## Configuration

| Variable | Défaut | Rôle |
|---|---|---|
| `DB_HOST`, `DB_PORT`, `DB_NAME` | `localhost`, `5432`, `university_db` | Base PostgreSQL |
| `DB_USERNAME`, `DB_PASSWORD` | `auth_user`, `auth_dev_pass` | Utilisateur SQL du schéma `schema_auth` |
| `JWT_PRIVATE_KEY_PATH` | vide | Clé RSA PEM PKCS#8. Si la variable est vide, une clé éphémère est générée au démarrage (développement seulement) |
| `JWT_TTL` | `PT15M` | Durée de vie du jeton |
| `AUTH_DEMO_ACCOUNTS` | `false` (`true` dans `docker-compose.yml`) | Crée les comptes de test |
| `AUTH_DEMO_PASSWORD` | `Demo2026!` | Leur mot de passe |

Comptes de test, créés seulement si `AUTH_DEMO_ACCOUNTS=true`. Leurs identifiants sont ceux des exemples du contrat :

| E-mail | Rôle |
|---|---|
| `amina.manga@univ.test` | STUDENT |
| `agent.inscriptions@univ.test` | INSCRIPTION_AGENT |
| `agent.finances@univ.test` | FINANCE_AGENT |
| `agent.scolarite@univ.test` | ACADEMIC_AGENT |
| `admin@univ.test` | ADMIN |

## Tests

```powershell
cd services/auth
mvn -B verify      # 36 tests : JUnit + PostgreSQL 16 réel (Testcontainers, Docker requis)
```

Ils couvrent l'inscription, la connexion, `/me`, la gestion des comptes, le format des erreurs, la clé publique et la corrélation. Ils comprennent aussi **S01** (jeton absent, expiré, d'une autre clé, HS256, modifié, d'un autre émetteur) et **S02** (un étudiant sur les routes ADMIN).

Pour vérifier que le service en marche respecte le contrat :

```powershell
python docs/api/scripts/contract_smoke.py --scenario auth --auth http://localhost:8081
```
