# Rapport de tests : Étudiants, Inscriptions et écrans M2

Tests exécutés par M4 le 11/12/2026 sur le code intégré : services `services/etudiants` et `services/inscriptions`, écrans du dossier `frontend/front-App`. La pile complète tourne avec `docker compose` : Gateway, Authentification, Étudiants, Inscriptions, PostgreSQL 16, simulateur de Paiements et Notifications (WireMock). Les jetons sont de vrais jetons RS256 émis par `auth-service`.

## Synthèse

| Niveau | Outil | Résultat | Détail |
|---|---|---|---|
| Unitaire et intégration, Étudiants | JUnit 5, MockMvc | **16 / 16** | [`../tests/m2-junit.md`](../tests/m2-junit.md) |
| Unitaire et intégration, Inscriptions | JUnit 5, MockMvc, Testcontainers (PostgreSQL réel) | **21 / 21** | idem |
| Unitaire, interface (toute l'application) | Vitest | **128 / 128** (29 fichiers, dont 7 pour les écrans M2) | `npm run test:ci` |
| Acceptation, serveur simulé (toute l'application) | Playwright, ordinateur et téléphone | **137 réussis**, 1 ignoré volontairement | `npm run e2e` |
| Acceptation, écrans M2 seuls | Playwright | **28 / 28** (14 tests × 2 appareils) | `tests-e2e/m2.spec.ts` |
| Accessibilité WCAG 2.1 AA | axe-core | **32 / 32**, dont les 6 écrans M2 | `tests-e2e/a11y.spec.ts` |
| Acceptation, pile réelle | Playwright à travers la Gateway | **6 / 6**, dont le parcours complet | `npm run e2e:real` |
| Contrat, Authentification + Étudiants + Inscriptions | `contract_smoke.py --scenario all` | **35 / 35** (code et format) | ci-dessous |
| Contrat, intégration de bout en bout | `contract_smoke.py --scenario integration` | **29 / 29** | ci-dessous |
| Contrat, Gateway | `contract_smoke.py --scenario gateway` | **22 / 22** | ci-dessous |
| Sécurité S01 à S04 | `contract_smoke.py --scenario security` | **35 / 35** | ci-dessous |
| Collection Postman | Newman 6 | **21 requêtes, 23 vérifications, 0 échec** | [`DAP417-M2.postman_collection.json`](DAP417-M2.postman_collection.json) |
| Panne de Paiements (R01) | appels API, simulateur en mode `DOWN` | **réussi** | ci-dessous |
| Rejet après paiement (I03) | appels API, simulateur | **réussi** | ci-dessous |

## Tests du catalogue

| Test | Ce qui est vérifié | Comment | Résultat |
|---|---|---|---|
| U01 | INCOMPLET → VALIDE refusé ; INCOMPLET repasse par SOUMIS ; VALIDE et REJETE définitifs | `EnrollmentStatusTest` | RÉUSSI |
| U02 | Rejet sans motif : 422 `REASON_REQUIRED` | `EnrollmentControllerContractTest`, écran (motif obligatoire dans la boîte de dialogue) | RÉUSSI |
| A01 | `GET /api/enrollments/my` : 200, page `{content, page}`, dates avec fuseau | `contract_smoke.py` | RÉUSSI (était ÉCHOUÉ, ANO-004) |
| A04 | Seconde décision sur une demande VALIDE : 409 | Postman (dernière requête), `EnrollmentOrchestrationTest` | RÉUSSI |
| A05 | Seconde demande active la même année (RG6) : 409 `ACTIVE_ENROLLMENT_EXISTS` | `contract_smoke.py`, `EnrollmentControllerContractTest` | RÉUSSI |
| N3 | Profil incomplet : 422, message en français sous le champ ; fichier vide ou de type inconnu refusé | `contract_smoke.py`, `StudentControllerContractTest`, `DocumentStorageServiceTest`, écran Mes pièces | RÉUSSI |
| S01 | Sans jeton, jeton falsifié, HS256, `alg: none`, rôle ou identité modifiés : 401 avec un `Problem` | `contract_smoke.py --scenario security` | RÉUSSI |
| S02 | Étudiant qui décide ou liste toutes les demandes : 403 | `contract_smoke.py`, écrans (menu et routes réservés aux agents) | RÉUSSI |
| S03 | Étudiant B qui lit le profil ou la demande de A : 403 | `contract_smoke.py`, Postman | RÉUSSI |
| S04 | Routes `/internal/` appelées de l'extérieur, même déguisées : 403 de la Gateway | `contract_smoke.py`, Postman | RÉUSSI |
| I01 | Parcours complet sur base réelle : compte, profil, 4 pièces, demande INCOMPLET, pièces conformes, renvoi (SOUMIS), prise en charge, validation (VALIDE), historique | `real/integration-real.spec.ts` (navigateur), Postman | RÉUSSI |
| I03 | Rejet d'une demande payée : REJETE, référence de paiement gardée, signalement à Paiements, alerte à l'agent des finances | appel API ; journal du simulateur | RÉUSSI |
| R01 | Paiements en panne pendant la validation | appel API, `DEMO_PAYMENT_MODE=DOWN` | RÉUSSI |

## Détail des vérifications sur la pile réelle

### Panne de Paiements (R01, scénario 7)

1. Service Inscriptions relancé avec `DEMO_PAYMENT_MODE=DOWN` ; demande complète créée, prise en charge par l'agent.
2. Validation : **503 `DEPENDENCY_UNAVAILABLE`**, « Le service Paiements ne répond pas. La demande reste dans son état actuel ; réessayez après rétablissement. »
3. État en base : **EN_COURS_VERIFICATION**, inchangé, comme le prévoit le cahier de conception (§10).
4. Service relancé avec `DEMO_PAYMENT_MODE=CONFIRME`, nouvelle validation : **200, VALIDE**.
5. Historique : création (INCOMPLET) → SOUMIS → EN_COURS_VERIFICATION → VALIDE.

### Rejet après paiement (I03, scénario 4)

Demande payée (CONFIRME), puis rejetée avec un motif. Le simulateur a reçu :

- `POST /api/payments/internal/flag-rejected-enrollment` avec `{"enrollmentId": "…"}` (format du contrat), réponse 204 ;
- `POST /api/notifications/internal` de type `FINANCIAL_ALERT` pour l'agent des finances.

### Notifications (M2-5, M2-9)

Toutes les notifications partent sur `POST /api/notifications/internal`. Types reçus par le simulateur pendant les tests : `ENROLLMENT_SUBMITTED`, `ENROLLMENT_INCOMPLETE`, `ENROLLMENT_IN_REVIEW`, `ENROLLMENT_VALIDATED`, `DOCUMENT_REVIEWED`, `FINANCIAL_ALERT`. Ce sont les valeurs de `NotificationEventType` du contrat.

### Écarts restants avec le contrat

`contract_smoke.py` relève un seul champ que le contrat ne décrit pas : `history`, dans la réponse d'une demande. Il est vide dans les listes et rempli quand on lit une demande seule. Il ne gêne pas le front, qui lit l'historique par `GET /api/enrollments/{id}/history`. À ajouter au contrat ou à retirer du service ; décision à prendre en équipe.

## Corrections faites pendant ces tests

| Problème trouvé | Correction | Test ajouté |
|---|---|---|
| Passage INCOMPLET → EN_COURS_VERIFICATION encore permis (`EnrollmentStatusTest` échouait dans l'archive) | Retiré : une demande incomplète repasse par SOUMIS | test existant, maintenant réussi |
| Signalement de rejet envoyé avec `idInscription` | Corps `{"enrollmentId": …}` du contrat | vérifié sur la pile (journal du simulateur) |
| Champ `erreurs` envoyé en double de `errors` dans chaque erreur | Retiré (l'équipe a choisi des noms de champs en anglais) | `jsonPath("$.erreurs").doesNotExist()` dans les deux `*ControllerContractTest` |
| Méthode HTTP non prévue (par exemple `POST` sur une route en lecture) : **500** | 405 `METHOD_NOT_ALLOWED` ; chemin inconnu : 404 `NOT_FOUND` | `unsupportedMethodReturns405InsteadOf500` dans les deux services |
| Collection Postman : fichiers non joints aux dépôts, donc demande INCOMPLET, prise en charge 409 et validation 422, sans qu'aucun test ne le signale | Fichier `piece-justificative-demo.pdf` joint ; code attendu vérifié à chaque requête | 23 vérifications |

## Rejouer

```powershell
# Services Java
cd services/etudiants;    mvn -B verify
cd services/inscriptions; mvn -B verify

# Pile complète, puis contrat
docker compose up -d --build
python docs/api/scripts/contract_smoke.py --gateway http://localhost:8080 --tokens auth --auth http://localhost:8080 --scenario integration

# Postman en ligne de commande (depuis docs/membre-2)
npx newman run DAP417-M2.postman_collection.json --env-var gatewayUrl=http://localhost:8080 --env-var demoPassword=Demo2026! --working-dir .

# Front
cd frontend/front-App
npm run test:ci
npm run e2e
npm run start:gateway      # dans un autre terminal, puis :
npm run e2e:real
```

La Gateway limite les connexions à 10 par minute et par adresse. Entre deux scénarios de `contract_smoke.py`, attendre une minute ; sinon des connexions sont refusées en 429 et les appels suivants échouent.
