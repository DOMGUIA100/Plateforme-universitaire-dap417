# Contrat d'API consolidé

Le contrat [`openapi.yaml`](openapi.yaml) (OpenAPI 3.1) décrit les 41 opérations publiques et internes des 6 services et de la Gateway. Les règles communes sont dans [`CONVENTIONS.md`](CONVENTIONS.md), qui liste aussi **les écarts à corriger par chaque membre**.

| Service | Responsable | Opérations |
|---|---|---|
| Auth (8081) | M1 | 5 |
| Students (8082) | M2 | 8 |
| Enrollments (8083) | M2 | 9 |
| Payments (8084) | M3 | 9 |
| Results (8085) | M3 | 5 |
| Notifications (8086) | M1 | 4 |
| Gateway — supervision (8080) | M1 | 1 |

Les routes `…/internal/…` sont réservées aux appels entre services (étiquette `Internal`).

## Installation (une seule fois)

```powershell
cd docs/api
npm install --save-dev --save-exact @redocly/cli @stoplight/prism-cli openapi-typescript
```

## Commandes

| Commande | Effet |
|---|---|
| `npm run lint` | Vérifie le contrat (Redocly, règles de `redocly.yaml`) |
| `npm run docs` | Génère la documentation HTML dans `dist/api-docs.html` |
| `npm run mock` | Lance le **serveur simulé** sur http://localhost:4010 à partir des exemples du contrat |
| `npm run mock:dynamic` | Pareil, avec des données générées aléatoirement à chaque appel |
| `npm run types` | Génère les types TypeScript du front (`frontend/front-App/src/app/core/api/api-types.ts`) |

Sans npm, une vérification minimale reste possible avec Python (`pyyaml` et `jsonschema`, fournis avec Anaconda). Elle contrôle les `$ref`, les `operationId`, les réponses 2xx et 401, et la validité de chaque exemple :

```powershell
python docs/api/scripts/check_contract.py docs/api/openapi.yaml
```

## Développer le front sans le backend

Le serveur simulé renvoie les exemples du contrat. Il vérifie aussi la présence de l'en-tête `Authorization` (sans valider le jeton) et refuse les corps de requête non conformes au schéma (422).

Pour obtenir une réponse d'erreur précise, l'interface envoie l'en-tête `Prefer` :

```http
GET /api/enrollments/my
Authorization: Bearer x
Prefer: code=503
```

Ce mécanisme sert à développer et tester les **4 états** de chaque écran (chargement, données, vide, erreur) et les scénarios d'échec, sans attendre que les services tournent.

- Toutes les routes publiques documentent une **503** : c'est ce que renvoie la Gateway quand le service en aval est arrêté (exigence N6, test R01). `Prefer: code=503` fonctionne donc partout.
- Quand une opération a plusieurs réponses 2xx, Prism renvoie la plus petite. `POST /api/payments` répond ainsi **200** (rejeu) par défaut : envoyer `Prefer: code=201` pour simuler une création.
- Un code non documenté pour l'opération donne 404 : c'est le signe qu'il manque au contrat.

## Vérifications

- `npm run lint` est la référence : 0 erreur exigée avant toute PR. Les exceptions sont listées et justifiées dans `.redocly.lint-ignore.yaml`.
- `npm run types` régénère `api-types.ts`. Le front s'appuie dessus (`core/api/api-models.ts`) : si le contrat change un rôle, le build du front échoue tant que le code n'est pas aligné.

## Faire évoluer le contrat

1. Modifier `openapi.yaml` sur une branche, avec un exemple pour chaque nouvelle réponse JSON.
2. Lancer `npm run lint` (ou le script Python).
3. Ouvrir une PR relue par M4 **et** par le responsable du service concerné.
4. Mettre à jour le code du service dans la même PR ou dans une PR liée.

Chaque service expose aussi son propre contrat (`/v3/api-docs` avec springdoc). Avant la semaine 7, M4 compare chacun de ces contrats au contrat consolidé.
