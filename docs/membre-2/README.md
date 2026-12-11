# Membre 2 : services Étudiants et Inscriptions

Ce dossier décrit le travail du Membre 2 (M2) : deux services Spring et six écrans Angular. Les services sont intégrés au dépôt commun depuis le 11/12/2026.

## Ce qui est livré

| Élément | Emplacement | Rôle |
|---|---|---|
| Service Étudiants | `services/etudiants` (`student-service`, port interne 8082) | Profil étudiant, matricule, dépôt et examen des pièces justificatives |
| Service Inscriptions | `services/inscriptions` (`enrollment-service`, port interne 8083) | Demandes d'inscription, états, historique, décision de l'agent, appels à Paiements et Notifications |
| Écrans étudiant | `frontend/front-App/src/app/features/student/` | Mon profil, Mes pièces, Demande d'inscription, Mon dossier |
| Écrans agent | `frontend/front-App/src/app/features/agent/` | File des demandes, Examen d'une demande |
| Partenaires simulés | `infra/mock-partners/` (WireMock) | Paiements et Notifications, tant que les services de M3 ne sont pas branchés |
| Schémas | `docs/schemas/inscription-etats.mmd`, `docs/schemas/inscription-sequence.mmd` | États d'une demande, séquence d'une inscription |

## Documents de ce dossier

- [conception.md](conception.md) : modèle de données, règles de gestion, états.
- [api.md](api.md) : routes exposées par les deux services, à lire avec le contrat `docs/api/openapi.yaml`.
- [rapport-tests.md](rapport-tests.md) : résultats des tests (JUnit, front, bout en bout, plateforme réelle).
- [DAP417-M2.postman_collection.json](DAP417-M2.postman_collection.json) : 21 requêtes envoyées à la Gateway. Commencer par 00a (création d'un compte) et 00b (connexion de l'agent). Les dépôts joignent `piece-justificative-demo.pdf` : dans Postman, placer ce fichier dans le dossier de travail (Réglages > Général > Working directory) ou le choisir à la main. En ligne de commande : voir [rapport-tests.md](rapport-tests.md#rejouer).
- [historique-revision.md](historique-revision.md) : corrections apportées par M2 lors de la révision.
- `piece-justificative-demo.pdf` : pièce fictive, sans donnée personnelle, pour essayer le dépôt.

## Lancer

Depuis la racine du dépôt :

```powershell
copy .env.example .env      # une seule fois
docker compose up -d --build
```

Ou bien `infra/integration/start.ps1`, qui attend aussi que la Gateway réponde. Le front se lance avec `npm run start:gateway` dans `frontend/front-App`.

Pour simuler une panne de Paiements, mettre `DEMO_PAYMENT_MODE=DOWN` dans `.env`, puis relancer `enrollment-service`.

## Ce qui a changé à l'intégration (M4, 11/12/2026)

- Le code de l'archive `dap417-membre2-ameliore-corrige.zip` a été placé dans `services/etudiants` et `services/inscriptions`. Chaque service a désormais son propre `pom.xml` et son propre Dockerfile, comme les autres services : la CI les construit et les teste un par un.
- Les fichiers `compose.m2.yml` et le correctif RS256 ne servent plus : les deux services font partie du `docker-compose.yml` principal et valident les jetons RS256 de `auth-service` grâce à sa clé publique.
- Le passage INCOMPLET → EN_COURS_VERIFICATION a été retiré : une demande incomplète repasse par SOUMIS. Avec ce correctif, `EnrollmentStatusTest` passe.
- Le signalement d'un rejet à Paiements envoie `{"enrollmentId": …}`, comme le prévoit le contrat.
- Les réponses simulées de Paiements suivent le format du contrat (`enrollmentId`, `paymentRef`, `status`).
- Sécurité : seuls les jetons RS256 du service Authentification sont acceptés. La solution de secours HS256 (clé partagée écrite dans le code) et le mode démo (identité lue dans les en-têtes `X-Demo-*`, sans jeton) ont été retirés. Les tests de contrat passent par le vrai filtre JWT.
- Seuls les chemins du contrat restent : les doublons en français (`/api/inscriptions`, `/api/etudiants`, `/profil`, paramètres `statut` et `taille`…) ont été retirés.
- Les erreurs n'envoient plus le champ `erreurs` en double de `errors`. Une méthode HTTP non prévue renvoie 405 au lieu de 500.
- L'adaptateur `legacy-compat.interceptor.ts` du front, qui convertissait les anciens formats de M2, a été retiré : les services suivent maintenant le contrat.
- Les écrans M2 du front, qui n'étaient jusque-là que des pages d'attente, sont maintenant réalisés et testés.
- L'ancien dossier `dap417-membre2/`, les deux archives ZIP et leur guide d'installation `read me.pdf` ont été retirés de la branche.
