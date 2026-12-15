# Conventions du contrat d'API — DAP 417

Responsable : M4 (lot « Interface, intégration et qualité »).
Contrat de référence : [`openapi.yaml`](openapi.yaml). En cas de désaccord entre le code d'un service et ce contrat, **on corrige l'un ou l'autre par une PR**, jamais en silence.

Décisions d'équipe prises le 06/12/2026 :

| Sujet | Décision |
|---|---|
| Langue des chemins et des champs JSON | **Anglais**, comme le code déjà écrit (`/api/enrollments`, `/api/payments`, `enrollmentId`, `amount`…). Les valeurs d'énumérations restent en français, comme dans le code (`SOUMIS`, `CONFORME`, `EN_ATTENTE`…). |
| Identifiants | **UUID** partout (utilisateurs, étudiants, inscriptions, formations, pièces, paiements, résultats, notifications). |
| Format d'erreur (N4) | **Problem Details** (RFC 9457), conforme au cahier §7.3. |

---

## 1. Chemins

- Routes publiques : `/api/{ressource}/…`, en anglais, au pluriel : `auth`, `students`, `formations`, `enrollments`, `payments`, `results`, `notifications`.
- Ressources de l'utilisateur connecté : suffixe `/my` (listes) ou `/me` (profil), comme dans le code existant.
- **Routes inter-services : `/api/{service}/internal/…`**. Elles exigent l'en-tête `X-Internal-Service-Token`. **La Gateway renvoie 403 pour tout chemin contenant `/internal/`** (test S04).
- Actions métier : un sous-chemin verbal en `PATCH` ou `POST` (`/take`, `/decide`, `/resubmit`, `/read`, `/offline-confirmation`).

## 2. Authentification et rôles

- `Authorization: Bearer <JWT>` sur toutes les routes sauf `register`, `login`, `GET /api/formations` et `callback`.
- Claims du JWT (lus par M2 dans `JwtSecurityConfiguration`) :
  - `sub` : UUID de l'utilisateur ;
  - `email` ;
  - `role` : une valeur parmi `STUDENT`, `INSCRIPTION_AGENT`, `FINANCE_AGENT`, `ACADEMIC_AGENT`, `ADMIN`. Les services ajoutent le préfixe `ROLE_` côté Spring.
  - `name` : prénom et nom, pour l'en-tête de l'interface ;
  - `iss` : `dap417-auth` ; `iat`, `exp`, `jti`.
- Durée de vie : 15 min (`expiresIn: 900`).
- **Signature RS256** (cahier §9), décidée au lot M1 le 06/12/2026. Seul le service Authentification détient la clé privée.
  La clé publique est publiée au format JWK Set sur `http://auth-service:8081/.well-known/jwks.json` (réseau interne).
  Chaque service vérifie la signature, l'expiration et l'émetteur avec cette clé, sans secret partagé :

  ```yaml
  spring.security.oauth2.resourceserver.jwt:
    jwk-set-uri: ${JWT_JWK_SET_URI:http://auth-service:8081/.well-known/jwks.json}
  ```

  En Java : `NimbusJwtDecoder.withJwkSetUri(uri).build()` à la place de `withSecretKey(...)`. Le reste de
  la configuration (lecture de `role`, `sub`, préfixe `ROLE_`) ne change pas. Vérifier aussi `iss = dap417-auth`
  (`JwtValidators.createDefaultWithIssuer("dap417-auth")`).

  **M2 : fait.** Étudiants et Inscriptions vérifient le RS256 par le JWKS (`JWT_JWK_SET_URI`) et l'émetteur `dap417-auth`
  (intégré dans `services/etudiants` et `services/inscriptions` le 11/12/2026).

## 3. Format d'erreur unique (N4)

Type de contenu `application/problem+json`. Exemple :

```json
{
  "type": "about:blank",
  "title": "ENROLLMENT_INCOMPLETE",
  "status": 422,
  "detail": "Votre dossier est incomplet : déposez votre relevé de notes avant de soumettre.",
  "path": "/api/enrollments",
  "correlationId": "9f82a1c4-6b1e-4c7a-9d0e-1f2a3b4c5d6e",
  "errors": [{ "field": "academicYear", "message": "Format attendu : AAAA-AAAA" }]
}
```

- `title` : **code stable en MAJUSCULES**. Le front s'en sert pour choisir le message.
- `detail` : message lisible, **en français**, affichable tel quel à l'utilisateur.
- `errors` : tableau vide si l'erreur ne porte pas sur un champ précis.
- Jamais de trace Java, de nom de table ou de requête SQL.
- Dans Spring Boot 3 : `ProblemDetail` + `setProperty("path", …)`, `setProperty("correlationId", …)` et `setProperty("errors", …)`.

## 4. Codes HTTP

| Code | Usage |
|---|---|
| 200 | Lecture, mise à jour, **rejeu idempotent** d'un paiement |
| 201 | Création |
| 202 | Notification acceptée pour envoi différé |
| 204 | Callback traité ou ignoré (état final), signalement interne |
| 400 | JSON illisible, type de paramètre invalide (UUID mal formé…) |
| 401 | JWT absent, expiré ou falsifié ; signature de callback invalide |
| 403 | Rôle insuffisant **ou** ressource d'un autre utilisateur ; route `/internal/` appelée de l'extérieur |
| 404 | Ressource inconnue |
| 409 | Conflit d'état : doublon (RG6), état final, paiement non confirmé (RG1) |
| 413 | Fichier > 5 Mo |
| 415 | Type de fichier refusé |
| 422 | **Validation des champs** et règles métier (RG2, motif obligatoire…) |
| 503 | Service partenaire indisponible ou délai de 3 s dépassé |

## 5. Pagination

- Paramètres : `page` (à partir de 0, défaut 0) et `size` (défaut **20**, max 100).
- Réponse : format `PagedModel` de Spring Data (mode `VIA_DTO`) :

```json
{ "content": [ … ], "page": { "size": 20, "number": 0, "totalElements": 57, "totalPages": 3 } }
```

Côté Spring : `@EnableSpringDataWebSupport(pageSerializationMode = VIA_DTO)` sur la classe d'application. Retourner directement un `Page<T>` produit un format instable (avertissement Spring Data depuis 3.3).

## 6. En-têtes transverses

| En-tête | Règle |
|---|---|
| `X-Correlation-Id` | UUID généré par la Gateway s'il est absent, propagé à chaque appel et écrit dans chaque log et chaque erreur |
| `Idempotency-Key` | Obligatoire sur `POST /api/payments`. Une clé par tentative de paiement côté interface (UUID) ; unique par étudiant |
| `X-Signature` et `X-Timestamp` | Callback de l'opérateur : `X-Signature = hex(HMAC-SHA256(secret, X-Timestamp + "." + corps brut))`. Refus si l'horodatage a plus de 5 min |
| `X-Internal-Service-Token` | Secret partagé, routes `/internal/` uniquement |

## 7. Formats de données

- Dates et heures : ISO 8601 **avec fuseau** (`2026-12-06T14:30:00Z`). Côté Java : `Instant` ou `OffsetDateTime`, pas `LocalDateTime`.
- Dates seules : `2026-12-06` (`LocalDate`).
- Montants : **entier en FCFA (XAF)**, sans décimales (`50000`).
- Année académique : `AAAA-AAAA` (`2026-2027`).
- Notes : nombre de 0 à 20, deux décimales au plus.

---

## 8. Écarts entre le code actuel et le contrat

Relevé le 06/12/2026 sur `origin/membre-2` (`3fa904e`) et `origin/membre-3` (`6c481bd`), complété le 07/12/2026 par une relecture complète du code des deux branches (M2-9 à M2-11, M3-9 à M3-11).

### M2 — Étudiants et Inscriptions

| # | Écart | Action | État au 11/12/2026 |
|---|---|---|---|
| M2-1 | Erreurs au format `ApiError` (`timestamp`, `error`, `message`, `fieldErrors`) | Passer à `ProblemDetail` (§3) dans les deux `GlobalExceptionHandler` | Corrigé, vérifié sur la pile |
| M2-2 | Validation des champs en **400** `VALIDATION_ERROR` | Renvoyer **422** (cahier §7.2) | Corrigé, vérifié sur la pile |
| M2-3 | `Page<T>` renvoyé directement | Activer `VIA_DTO` (§5) | Corrigé, vérifié sur la pile |
| M2-4 | Dates en `LocalDateTime` | `Instant` ou `OffsetDateTime` (§7) | Corrigé, vérifié sur la pile |
| M2-5 | Notifications envoyées sur `POST /api/notifications` | Appeler `POST /api/notifications/internal` | Corrigé, vérifié sur la pile |
| M2-6 | `PaymentClient` attend un objet `{paymentRef, status}` | Rien à changer : c'est ce que définit le contrat (voir M3-4) | Rien à faire |
| M2-7 | 401 renvoyée **sans corps** (comportement par défaut de Spring) | Ajouter un `AuthenticationEntryPoint` qui écrit un `Problem` (`UNAUTHORIZED`), comme pour les autres erreurs | Corrigé, vérifié sur la pile |
| M2-8 | Messages de validation en anglais (`must not be blank`) | Messages en français dans les annotations (`@NotBlank(message = "Le nom est obligatoire.")`) : le front les affiche tels quels | Corrigé, vérifié sur la pile |
| M2-9 | `eventType` des notifications construit à partir du statut français (`ENROLLMENT_SOUMIS`, `ENROLLMENT_VALIDE`…, `DOCUMENT_NON_CONFORME`) | Valeurs de `NotificationEventType` : `ENROLLMENT_SUBMITTED`, `ENROLLMENT_INCOMPLETE`, `ENROLLMENT_IN_REVIEW`, `ENROLLMENT_VALIDATED`, `ENROLLMENT_REJECTED`, `DOCUMENT_REVIEWED` | Corrigé, vérifié sur la pile |
| M2-10 | Codes d'erreur différents du contrat : `INCOMPLETE_DOSSIER`, `PROFILE_EXISTS`, `REJECTION_REASON_REQUIRED`, `INVALID_STATE` / `FINAL_STATE` / `INVALID_TRANSITION` | `ENROLLMENT_INCOMPLETE`, `PROFILE_ALREADY_EXISTS`, `REASON_REQUIRED`, `STATE_CONFLICT` (champ `title` du `Problem`) | Corrigé, vérifié sur la pile |
| M2-11 | Rejet d'une demande impossible quand Paiements ne répond pas : `reject()` appelle `getPaymentByEnrollment()` sans traiter le 503 | Rejeter quand même, noter « paiement non vérifié » dans l'historique et envoyer le signalement financier plus tard | Corrigé (test JUnit `paymentOutageDoesNotBlockRejectionAndQueuesFinancialCheck`) |

M2-1 à M2-4, M2-7 et M2-8 ont été **constatés sur les services en marche** le 06/12/2026 (pile d'intégration, JWT réel) : voir [`docs/tests/conformite-contrat-M2.md`](../tests/conformite-contrat-M2.md). Les codes HTTP et les règles RG1, RG6 sont corrects. En attendant les corrections, le front convertit M2-1 à M2-4 à son entrée (`core/api/legacy-compat.interceptor.ts`, à supprimer ensuite).

**11/12/2026** : tous les écarts M2 sont corrigés. Vérification sur la pile complète (Gateway, jetons RS256 réels) par `contract_smoke.py` (35 / 35, 29 / 29, 35 / 35) et par le simulateur de partenaires (types d'événements, corps du signalement). L'adaptateur `legacy-compat.interceptor.ts` du front a été retiré. Détail : [`docs/membre-2/rapport-tests.md`](../membre-2/rapport-tests.md).


### M3 — Paiements et Résultats

| # | Écart | Action |
|---|---|---|
| M3-1 | Identifiants `Long` (`id`, `enrollmentId`, `studentId`) | Passer en **UUID** ; sinon l'appel d'Inscriptions vers Paiements échoue |
| M3-2 | Identité lue dans l'en-tête `X-User-Id` | Lire `sub` dans le JWT (sinon n'importe qui peut payer pour un autre) |
| M3-3 | Idempotence par le champ `paymentRef` du corps | Lire l'en-tête **`Idempotency-Key`** ; `paymentRef` devient la **référence générée par le serveur** (`PAY-2026-00412`) |
| M3-4 | `GET …/internal/by-enrollment/{id}` renvoie une **liste** | Renvoyer **un seul** `PaymentStatusSummary` : le paiement `CONFIRME` s'il existe, sinon le plus récent ; 404 s'il n'y en a aucun |
| M3-5 | `GET /api/payments/my` renvoie une liste | Renvoyer une page (§5) |
| M3-6 | Routes manquantes | `GET /api/payments`, `GET /api/payments/{id}`, `PATCH …/offline-confirmation`, `GET /api/payments/alerts`, `POST /api/payments/callback`, `POST …/internal/flag-rejected-enrollment` |
| M3-7 | Montant en `BigDecimal` avec minimum 0,01 | Entier FCFA ≥ 1 (§7) |
| M3-8 | Aucun format d'erreur | `ProblemDetail` (§3) |
| M3-9 | Spring Boot **4.2.0** et base H2 en mémoire (`ddl-auto: update`) | Spring Boot **3.5.16** comme le reste du projet ; PostgreSQL `schema_payments` avec `payment_user`, tables créées par Flyway, `ddl-auto: validate` |
| M3-10 | Route `…/internal/by-enrollment/{id}` sans contrôle de `X-Internal-Service-Token` | Vérifier le jeton interne (comparaison en temps constant), 403 sinon |
| M3-11 | Service Résultats absent (`services/resultats/` vide) | Les 5 routes `/api/results/**` du contrat, import CSV et publication (RG7) |

**15/12/2026** : M3-1 à M3-11 traités sur la branche `membre-4` (reprise du travail de M3, fusionné avec son historique) : Paiements et Résultats suivent le contrat (UUID, `sub` du JWT RS256, `Idempotency-Key`, montant entier, pages, `ProblemDetail`, jeton interne comparé en temps constant, Spring Boot 3.5.16, PostgreSQL + Flyway). Les deux services sont dans `docker-compose.yml` ; Inscriptions interroge le vrai service Paiements. Codes de refus propres à Paiements : 409 `ALREADY_PAID`, 409 `PAYMENT_IN_PROGRESS` (un paiement de la même demande est encore EN_ATTENTE), 503 `PAYMENT_PROVIDER_UNAVAILABLE`, 401 `INVALID_SIGNATURE` (rappel).

### M1 — Gateway, Authentification, Notifications

| # | Point | Action |
|---|---|---|
| M1-1 | Signature du JWT : le cahier dit RS256, M2 vérifie en HS256 | **Décidé : RS256** avec clé publique sur `/.well-known/jwks.json` (§2). Le service Authentification refuse les jetons HS256. **M2** : fait, vérifié à travers la Gateway (§2). **M3** : même chose pour Paiements et Résultats dès qu'ils vérifient un jeton |
| M1-2 | Claims attendus par M2 | **Fait** : `sub` (UUID), `email`, `role`, plus `name`, `iss`, `iat`, `exp`, `jti` |
| M1-3 | Blocage de `/internal/` à la Gateway | **Fait** : 403 `INTERNAL_ROUTE`, avant l'authentification, sur le chemin décodé et sans tenir compte de la casse. La Gateway retire aussi `X-Internal-Service-Token` et `X-User-Id` des requêtes externes |
| M1-4 | Ajouts demandés par le front | `GET /api/auth/me` et `GET /api/admin/services/health` **faits** ; `GET /api/notifications/my/unread-count` avec le service Notifications |
| M1-5 | Erreurs de l'Authentification non prévues par le contrat | `CANNOT_CHANGE_OWN_ROLE` (422) et `USER_NOT_FOUND` (404) sur `PATCH /api/auth/users/{userId}/role` ; `VALIDATION_ERROR` (422) pour `page`/`size` hors limites |

## 9. Ajouts au cahier (§7.2)

Les routes ci-dessous n'existent pas dans le cahier. Elles sont ajoutées au contrat parce que le code ou l'interface en a besoin :

- `PATCH /api/enrollments/{id}/take`, `POST /api/enrollments/{id}/resubmit`, `GET /api/enrollments/{id}/history` (déjà codées par M2) ;
- l'état `A_VERIFIER` du dossier (déjà codé par M2) : dossier dont la validation a échoué parce que Paiements était indisponible ;
- `GET /api/auth/me` : afficher le nom de l'utilisateur dans l'en-tête ;
- `GET /api/payments/{id}` : suivre un paiement `EN_ATTENTE` jusqu'au callback ;
- `GET /api/payments/alerts` : alertes financières (BF9) ;
- `GET /api/notifications/my/unread-count` : badge du menu ;
- `GET` et `PUT /api/notifications/my/preferences` : page « Mes préférences » (amélioration 23). Les e-mails essentiels (dossier incomplet, décision, relances, paiement refusé) sont toujours envoyés ; l'étudiant choisit pour les autres ;
- `GET /api/admin/services/health` : écran « Santé des services » (BF13).

Le document de conception final (M4) reprendra ces changements.
