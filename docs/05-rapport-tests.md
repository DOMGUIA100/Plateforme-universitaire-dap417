# Rapport de tests

Projet DAP 417 — Plateforme universitaire intégrée. Tenu par M4 (cahier §12.3) et mis à jour à chaque passage.

**Dernière mise à jour : 07/12/2026.** Statuts du cahier : À FAIRE · RÉUSSI · ÉCHOUÉ · CORRIGÉ-RETESTÉ.
Règle appliquée : **aucun résultat n'est inscrit tant que le test n'a pas été exécuté**. Une ligne « À FAIRE » indique son responsable.

## 1. Synthèse

| Niveau (cahier §12.1) | Outil | Exécuté par | Résultat du dernier passage | Preuve |
|---|---|---|---|---|
| Unitaire — interface | Vitest (`ng test`) | M4 | **128 / 128 réussis** (29 fichiers) | `cd frontend/front-App ; npm run test:ci` |
| Unitaire et intégration — Étudiants, Inscriptions | JUnit, Testcontainers | M4, sur `services/etudiants` et `services/inscriptions` (11/12/2026) | **37 / 37 réussis** (16 + 21, dont PostgreSQL réel via Testcontainers) | [`tests/m2-junit.md`](tests/m2-junit.md) |
| Unitaire et intégration — Authentification | JUnit, Testcontainers (PostgreSQL 16 réel) | M1 (lot réalisé par M4) | **36 / 36 réussis** | `cd services/auth ; mvn -B verify` ; [`services/auth/README.md`](../services/auth/README.md) |
| Isolation SQL des 6 schémas | `infra/postgres/test-isolation.ps1` | M1 (lot réalisé par M4) | **25 / 25 vérifications** | `.\infra\postgres\test-isolation.ps1` |
| Unitaire et intégration — API Gateway | JUnit, WireMock (services lents, arrêtés, absents du réseau) | M1 (lot réalisé par M4) | **27 / 27 réussis** | `cd services/gateway ; mvn -B verify` ; [`services/gateway/README.md`](../services/gateway/README.md) |
| Contrat d'API | Redocly CLI | M4 | **0 erreur** sur 41 opérations | `cd docs/api ; npm run lint` |
| API et sécurité — services réels | `contract_smoke.py` (JWT réel) | M4, sur Étudiants et Inscriptions (M2) | 06/12 : comportement 16 / 17, format 4 / 17. **11/12 : 35 / 35 et 35 / 35** | [`membre-2/rapport-tests.md`](membre-2/rapport-tests.md) |
| API et sécurité — Authentification en marche | `contract_smoke.py --scenario auth` (vrais jetons RS256) | M1 (lot réalisé par M4) | Comportement **14 / 14** ; format conforme **14 / 14** | [`tests/conformite-contrat-auth.md`](tests/conformite-contrat-auth.md) |
| API et sécurité — à travers la Gateway en marche | `contract_smoke.py --scenario gateway` (pile `docker compose`) | M1 (lot réalisé par M4) | Comportement **22 / 22** ; format conforme **22 / 22** | [`tests/conformite-contrat-gateway.md`](tests/conformite-contrat-gateway.md) |
| Acceptation | Playwright, ordinateur 1280 px et téléphone 360 × 640 | M4 | **137 / 137 réussis** (dont 28 pour les écrans M2), 1 ignoré volontairement (clavier : ordinateur seulement) | [`tests/e2e-resultats.md`](tests/e2e-resultats.md) |
| Acceptation — pile réelle (Connexion, Création de compte, M2 à travers la Gateway) | Playwright contre `infra/integration/start.ps1` (Gateway, Authentification, Étudiants, Inscriptions, PostgreSQL) | M1 (lot réalisé par M4) | **6 / 6 réussis** (dont le parcours complet d'inscription, 11/12) | `npm run e2e:real` (voir `playwright.real.config.ts`) |
| API et sécurité — intégration de bout en bout (jetons RS256 réels, M2 derrière la Gateway) | `contract_smoke.py --scenario integration` | M1 (lot réalisé par M4) | 07/12 : comportement 28 / 29, format 18 / 29. **11/12 : 29 / 29 et 29 / 29** | [`tests/conformite-contrat-integration.md`](tests/conformite-contrat-integration.md) |
| Accessibilité WCAG 2.1 AA | axe-core | M4 | **72 / 72 réussis** (36 situations × 2 appareils, dont les 6 écrans M2 et les 6 écrans M3) | `a11y.spec.ts` ; résultats axe joints au rapport HTML |
| Sécurité S01 à S04 à travers la Gateway (pile complète, jetons piégés, routes internes déguisées) | `contract_smoke.py --scenario security` | M1 (lot réalisé par M4) | Comportement **35 / 35** ; format conforme **35 / 35** (11/12 ; 28 / 35 le 07/12) | [`tests/securite-S01-S04.md`](tests/securite-S01-S04.md) |
| Performance | k6 (P01, 500 utilisateurs) | M1 (lot réalisé par M4) | **RÉUSSI** : p95 = 229 ms (seuil 2 s), 0 erreur 5xx, 0 % d'échec sur 163 452 consultations | [`tests/p01-resultats.md`](tests/p01-resultats.md) ; `.\tests-perf\run-p01.ps1` |
| Résilience (arrêt réel d'un conteneur) | `docker compose stop` | M3 | À FAIRE | — |

## 2. Tableau des tests (§12.2 et §12.3)

Les données « simulées » viennent du serveur simulé (Prism, exemples du contrat) ; les pannes y sont injectées par `page.route()`. Les données « réelles » viennent des services de M2, lancés par `infra/integration/start.ps1`.

| N° | Test | Niveau | Données | Attendu | Obtenu | Preuve | Statut |
|---|---|---|---|---|---|---|---|
| U01 | Machine à états : INCOMPLET → VALIDE refusé (RG2), VALIDE et REJETE finaux | Unitaire | `EnrollmentStatusTest` (M2) | Transition refusée | Transitions refusées comme attendu (3 tests) | [`tests/m2-junit.md`](tests/m2-junit.md) | RÉUSSI |
| U02 | Rejet sans motif | Unitaire | `rejectionRequiresAReason` (M2) | Refusé (422) | Rejet refusé (« motif obligatoire »), état inchangé ; code 422 non vérifié par ce test | [`tests/m2-junit.md`](tests/m2-junit.md) | RÉUSSI (niveau service) |
| U03 | Callback avec mauvaise signature | Unitaire | `PaymentFlowTest` (Testcontainers) : signature falsifiée, horodatage de plus de 5 min | Rejeté | 401 `INVALID_SIGNATURE` dans les deux cas, paiement inchangé, aucune trace appliquée | `forgedOrStaleCallbacksAreRefused` | RÉUSSI |
| A01 | `GET /api/enrollments/my` | API | Étudiant connecté, service réel | 200 + JSON conforme ; sans jeton 401 | 06/12 : format non conforme (page Spring brute, dates sans fuseau). 11/12 : 200 et 401, format conforme | [`membre-2/rapport-tests.md`](membre-2/rapport-tests.md) | CORRIGÉ-RETESTÉ (ANO-004) |
| A02 | Double clic « Payer » (même `Idempotency-Key`) | API | `PaymentFlowTest` (Testcontainers) ; écran : clé gardée jusqu'à une réponse claire (Vitest) | 1 paiement | 201 puis 200 avec le **même** paiement, 1 seule ligne en base ; après une panne, le nouvel essai réutilise la clé | `scenario3SameIdempotencyKey…`, `payments-page.spec.ts` | RÉUSSI |
| A03 | Callback sur paiement déjà CONFIRME | API | `PaymentFlowTest` (Testcontainers) | 204, état inchangé | 204, statut CONFIRME conservé, trace `DEJA_FINAL` | `scenario2Callbacks…` | RÉUSSI |
| A04 | Agent valide un dossier déjà VALIDE (scénario 6) | API / service | `EnrollmentOrchestrationTest` (M2) | 409 | Seconde décision refusée (« ne peut plus être modifiée ») ; code 409 non vérifié par ce test | [`tests/m2-junit.md`](tests/m2-junit.md) | RÉUSSI (niveau service ; 409 à vérifier par appel HTTP) |
| A05 | 2e demande active la même année (RG6) | API | Étudiant réel, même formation | 409 | **409** | [`tests/conformite-contrat-M2.md`](tests/conformite-contrat-M2.md) | RÉUSSI |
| A06 | Notes en brouillon, puis publiées (RG4) | API | `ResultFlowTest` (Testcontainers) ; pile isolée à travers la Gateway | Liste vide, puis notes | `[]` pour l'étudiant tant que la note est en brouillon, puis la note `VALIDE` ; 409 `RESULT_ALREADY_PUBLISHED` sur une note publiée ; notification et e-mail « Résultats publiés » (MailHog) | `draftIsInvisibleToTheStudent…`, `m3-real.spec.ts` | RÉUSSI |
| S01 | Sans jeton ; jeton signé avec une autre clé | Sécurité | Service réel | 401 | **401** dans les 2 cas (corps vide : ANO-006) | [`tests/conformite-contrat-M2.md`](tests/conformite-contrat-M2.md) | RÉUSSI |
| S01-AUTH | Service Authentification : sans jeton, expiré, autre clé RSA, HS256 de développement, rôle modifié dans le jeton, autre émetteur ; mauvais mot de passe | Sécurité | JUnit + PostgreSQL réel ; service en marche | 401 `Problem` | **401** avec corps `Problem` dans les 7 cas ; même message pour une adresse inconnue et un mauvais mot de passe | `AuthApiIntegrationTest$S01JetonInvalide` ; [`tests/conformite-contrat-auth.md`](tests/conformite-contrat-auth.md) | RÉUSSI |
| S01-IHM | Session expirée côté interface | Acceptation | Réponse 401 injectée | Retour à la connexion avec message, puis à la page demandée | conforme | `auth.spec.ts` | RÉUSSI |
| S01-M1 | Connexion et création de compte : mauvais mot de passe, adresse déjà utilisée, règles du mot de passe, compte créé puis reconnexion | Acceptation | Simulées (401, 409, 429 injectés) et pile réelle | Message générique sans fuite, erreur sous le champ, session RS256 ouverte | conforme ; 3 / 3 sur la pile réelle | `login.spec.ts`, `real/auth-real.spec.ts` | RÉUSSI |
| S01-INT | Jeton HS256 de développement (accepté par M2 avant l'étape 5) présenté à Étudiants ; jeton RS256 du service Authentification présenté à Étudiants et Inscriptions | Sécurité | Pile complète, services réels | HS256 : 401 ; RS256 : accepté, droits appliqués (S02, S03) | **401** pour le HS256 ; RS256 accepté, 403 pour S02 et S03 | [`tests/conformite-contrat-integration.md`](tests/conformite-contrat-integration.md), `real/integration-real.spec.ts` | RÉUSSI |
| S02 | Étudiant appelle `PATCH …/decide` ; liste des demandes | Sécurité | Jeton étudiant, service réel | 403 | **403** dans les 2 cas | [`tests/conformite-contrat-M2.md`](tests/conformite-contrat-M2.md) | RÉUSSI |
| S02-AUTH | Étudiant sur `GET /api/auth/users` et `PATCH /api/auth/users/{id}/role` | Sécurité | Jeton étudiant réel | 403, rôle inchangé | **403**, rôle inchangé en base | `AuthApiIntegrationTest$GestionDesComptes` ; [`tests/conformite-contrat-auth.md`](tests/conformite-contrat-auth.md) | RÉUSSI |
| S01-GW | Jeton absent, expiré, d'une autre clé, d'un autre émetteur, présenté à la Gateway | Sécurité | Gateway réelle et test d'intégration | 401 `Problem`, requête non transmise | **401** ; aucune requête n'atteint le service | `GatewayIntegrationTest.s01…` ; [`tests/conformite-contrat-gateway.md`](tests/conformite-contrat-gateway.md) | RÉUSSI |
| N4-GW | Service arrêté, absent du réseau, ou plus lent que 3 s | Résilience | WireMock (port fermé, nom inexistant, réponse en 6 s) ; Paiements absent de la pile réelle | 503 `SERVICE_UNAVAILABLE` nommant le service, en 3 s au plus | **503** dans les 3 cas ; coupure mesurée entre 2,9 et 4,5 s | `GatewayIntegrationTest.service…` ; [`tests/conformite-contrat-gateway.md`](tests/conformite-contrat-gateway.md) | RÉUSSI |
| N2-GW | Limite de débit : rafale d'un utilisateur ; connexions répétées depuis une adresse IP | Sécurité | Test d'intégration ; 13 connexions réelles en rafale | 429 + `Retry-After`, autres utilisateurs non pénalisés | **429** `TOO_MANY_REQUESTS` avec `Retry-After` dans les 2 cas | `GatewayIntegrationTest.limite…` | RÉUSSI |
| N2-HTTPS | Production : HTTP, HTTPS, TLS, en-têtes de sécurité, ports publiés, CSP dans un vrai navigateur | Sécurité | Pile de production (`infra/prod/deploy.ps1`, v1.0.0) | HTTP → 301 vers HTTPS ; TLS 1.1 refusé ; HSTS, CSP, `X-Frame-Options` présents ; seul Nginx publié ; aucune violation de CSP | conforme ; `https-real.spec.ts` et `auth-real.spec.ts` : **4 / 4** sur HTTPS | [`06-deploiement.md`](06-deploiement.md) §3, `real/https-real.spec.ts` | RÉUSSI |
| N2-JWT | Clé de signature fixe en production : un jeton émis avant un redémarrage d'Authentification et de la Gateway reste valable | Sécurité | Pile de production | `GET /api/auth/me` : 200 après redémarrage | **200** | [`06-deploiement.md`](06-deploiement.md) §2 | RÉUSSI |
| N4-LOG | Même `X-Correlation-Id` dans les journaux de Nginx et de la Gateway (référence donnée par l'utilisateur) | Traçabilité | Pile de production, `req-etape7-prod` | Ligne Nginx et ligne Gateway avec la même référence | les deux lignes retrouvées | [`06-deploiement.md`](06-deploiement.md) §5 | RÉUSSI |
| D01 | Retour à la version précédente (cahier §13.4) | Déploiement | v1.0.0 puis v1.0.1 déployées, puis `deploy.ps1 -Rollback` | Images v1.0.0 en service, vérification de bout en bout réussie, données conservées | v1.0.1 → v1.0.0 en **50 s**, sans recompiler ; version absente refusée avant tout arrêt | [`06-deploiement.md`](06-deploiement.md) §4 | RÉUSSI |
| §13.4 | Journaux corrélés : une requête suivie de la Gateway au service | Exploitation | `X-Correlation-Id: req-9f82a1c4` sur `POST /api/auth/login` | Même identifiant dans les journaux des deux services | `[req-9f82a1c4]` présent dans `api-gateway` et `auth-service` | `docker compose logs api-gateway auth-service \| grep req-9f82a1c4` | RÉUSSI |
| S03 | Étudiant 1 lit le profil, puis la demande, de l'étudiant 2 (scénario 8, RG3) | Sécurité | 2 étudiants réels | 403, aucune donnée | **403** dans les 2 cas, aucune donnée renvoyée | [`tests/conformite-contrat-M2.md`](tests/conformite-contrat-M2.md) | RÉUSSI (appel direct au service ; à rejouer via la Gateway avec son journal) |
| S03-IHM | Étudiant ouvre l'administration ; 403 renvoyé par un service | Acceptation | Jeton étudiant ; 403 injecté | Page « Accès refusé » ; erreur sans « Réessayer » | conforme | `auth.spec.ts`, capture 10 de [`04-maquettes.md`](04-maquettes.md) | RÉUSSI |
| S04 | Appel externe vers `/internal/**` | Sécurité | Gateway réelle (docker compose) : jeton ADMIN ; chemin déguisé `%69nternal` sans jeton ; 8 variantes en test d'intégration | 403, aucune requête transmise au service | **403** `INTERNAL_ROUTE` dans tous les cas ; WireMock confirme qu'aucune requête n'a atteint un service | [`tests/conformite-contrat-gateway.md`](tests/conformite-contrat-gateway.md) ; `GatewayIntegrationTest.s04…` | RÉUSSI |
| S01-GW+ | Jetons piégés présentés à la Gateway : illisible, schéma Basic, `alg: none`, RS256 signé par une autre clé avec le vrai `kid`, HS256 de développement, vrai jeton dont le rôle, l'expiration ou l'identité (`sub`) est modifié | Sécurité | Pile complète (Gateway, Authentification, M2), jetons réels | 401, la requête n'atteint pas le service ; témoin : vrai jeton intact accepté | **401** dans les 9 cas, **200** pour le témoin | [`tests/securite-S01-S04.md`](tests/securite-S01-S04.md) | RÉUSSI |
| S02-GW | Étudiant puis agent sur la santé des services (ADMIN) ; étudiant sur la liste des comptes, sur la liste des demandes, qui se donne le rôle ADMIN, qui valide sa propre demande | Sécurité | Pile complète, jetons réels | 403 ; rôle inchangé | **403** dans les 6 cas ; rôle toujours `STUDENT` | [`tests/securite-S01-S04.md`](tests/securite-S01-S04.md) | RÉUSSI |
| S03-GW | Étudiant B lit le profil puis la demande de l'étudiant A (RG3) | Sécurité | Pile complète, 2 comptes réels | 403 ; témoin : A lit sa demande | **403** dans les 2 cas, **200** pour le témoin | [`tests/securite-S01-S04.md`](tests/securite-S01-S04.md) | RÉUSSI |
| S04-GW | Route interne de M2 (`/api/students/internal/…`) appelée de l'extérieur : jeton ADMIN, sans jeton, jeton interne deviné, `%69nternal`, `%2569nternal`, `INTERNAL`, `internal;x=1`, `x/../internal`, `//internal` | Sécurité | Pile complète | 403 dans tous les cas | **403** dans les 9 cas | [`tests/securite-S01-S04.md`](tests/securite-S01-S04.md) | RÉUSSI |
| I01 | Soumission avec pièces complètes, base réelle | Intégration | — | SOUMIS puis EN_COURS, historique | Parcours complet dans le navigateur : INCOMPLET → SOUMIS → EN_COURS_VERIFICATION → VALIDE, historique affiché | `real/integration-real.spec.ts`, [`membre-2/rapport-tests.md`](membre-2/rapport-tests.md) | RÉUSSI (11/12) |
| I02 | Paiement CONFIRME, Inscriptions arrêté puis relancé (scénario 1) | Intégration | — | Rien perdu | non exécuté | — | À FAIRE (M2, M3) |
| I03 | Rejet d'un dossier payé (scénario 4) | Intégration | `EnrollmentOrchestrationTest` (M2, Testcontainers + WireMock) | REJETE + CONFIRME, alerte financière | REJETE, référence de paiement gardée, alerte Paiements et notification financière envoyées | [`tests/m2-junit.md`](tests/m2-junit.md) | RÉUSSI (appels inter-services simulés par Mockito) |
| R01 | Paiements injoignable pendant la validation (scénario 7) — service | Résilience | `EnrollmentOrchestrationTest` (M2, simulateur en panne) | Dossier inchangé, état À VÉRIFIER, revalidation possible | Erreur levée ; dossier **inchangé** (EN_COURS_VERIFICATION, test `paymentOutageKeepsEnrollmentInReviewAndCanBeRetried`), validé ensuite quand le paiement revient CONFIRME | [`tests/m2-junit.md`](tests/m2-junit.md) | RÉUSSI. Sur la pile réelle (11/12) : 503 `DEPENDENCY_UNAVAILABLE`, demande inchangée (EN_COURS_VERIFICATION), puis VALIDE au retour de Paiements ([`membre-2/rapport-tests.md`](membre-2/rapport-tests.md)) |
| R01 | Même scénario avec `docker compose stop` du vrai service Paiements | Résilience | — | 503, dossier inchangé | non exécuté : Paiements (M3) pas encore intégré | — | À FAIRE (M3) |
| R01-IHM | Service arrêté vu par l'étudiant (scénario 7, N6) | Acceptation | Réponse 503 au format `Problem` injectée | Erreur limitée à la carte concernée, message et référence, « Réessayer » rétablit | conforme sur ordinateur et téléphone | `student.spec.ts`, `admin.spec.ts`, capture 03 de [`04-maquettes.md`](04-maquettes.md) | RÉUSSI |
| R02 | Notifications arrêté, puis redémarré (scénario 5) | Résilience | — | Notification livrée à la reprise | non exécuté : service Notifications pas encore réalisé (exclu du lot M1 réalisé par M4) | — | À FAIRE (Notifications) |
| R03 | Callback dupliqué (montant 50004) | Résilience | `PaymentFlowTest` (Testcontainers) : même `eventId` envoyé deux fois | Un seul effet | 1re réception appliquée, 2e tracée `DOUBLON` ; une seule notification | `scenario2Callbacks…` | RÉUSSI (niveau service ; l'opérateur simulé envoie bien deux rappels pour 50004) |
| P01 | 500 étudiants connectés consultent leur espace (compte, profil, demandes ; les résultats de M3 ne sont pas encore livrés), 1 à 3 s de lecture entre deux pages | Performance | 500 vrais comptes RS256, profils et demandes créés avant le test ; 1 min de montée, 3 min à 500, à travers la Gateway ; un seul PC portable (Docker Desktop) | p95 < 2 s, 0 erreur 5xx, < 1 % d'échecs | p95 **229 ms**, médiane 17 ms, p99 544 ms, max 2,4 s ; 548 requêtes/s ; **0** erreur 5xx ; 0 % d'échecs | [`tests/p01-resultats.md`](tests/p01-resultats.md) | RÉUSSI |
| F01 | Parcours : connexion → tableau de bord (demande, paiements, notifications) → notifications | Acceptation | Simulées | Parcours sans aide | conforme sur ordinateur et téléphone | `student.spec.ts`, captures 01 à 04 | RÉUSSI |
| F01 | Parcours complet compte → pièces → inscription → paiement → validation → résultats ; paiement refusé (50001) | Acceptation | Vraie pile isolée (Gateway, 7 services) | Parcours sans aide | Compte, pièces, demande, paiement Mobile Money confirmé par le rappel signé, validation ; note saisie, publiée puis lue par l'étudiant. Refus 50001 : `ECHOUE` et nouvel essai proposé (pile réelle par API, écran par Vitest) | `integration-real.spec.ts`, `m3-real.spec.ts` | RÉUSSI |
| F02 | Écrans M4 à 360 × 640 | Acceptation | Simulées | Fiches, pas de défilement horizontal, état d'erreur visible | 429 px au 1er passage (ANO-002), **360 px** après correction | `responsive.spec.ts`, captures `docs/captures/360/` | CORRIGÉ-RETESTÉ |
| N9 | Accessibilité WCAG 2.1 AA de chaque écran, de l'état d'erreur et de la boîte de dialogue | Acceptation | Simulées | 0 violation axe | 3 défauts au 1er passage (ANO-001, ANO-003), **0** après correction | `a11y.spec.ts` | CORRIGÉ-RETESTÉ |
| N9 | 4 états par écran (chargement, données, aucune donnée, erreur) | Unitaire et acceptation | Simulées ; lenteur et coupure réseau injectées | Les 4 états affichés selon la situation | conforme | `async-state.spec.ts`, `student.spec.ts` | RÉUSSI |
| N10 | Contrat d'API documenté et valide | Contrat | `openapi.yaml` | 0 erreur | **0 erreur** | `npm run lint` (Redocly) | RÉUSSI |

## 3. Anomalies (§12.4)

### ANO-001 — Contraste insuffisant dans la barre du haut
- **Test concerné** : N9 (axe-core). **Date** : 06/12/2026. **Détectée par** : M4, `a11y.spec.ts`. **Gravité** : majeure (WCAG 1.4.3).
- **Étapes** : 1) se connecter ; 2) ouvrir n'importe quel écran ; 3) lancer l'audit axe.
- **Obtenu** : nom de l'utilisateur gris foncé `#1a1b1f` sur bleu `#005cbb`, contraste **2,66:1**. **Attendu** : au moins 4,5:1.
- **Cause** : la barre d'outils Material impose sa propre couleur de texte à ses boutons ; la couleur réglée sur le bouton était ignorée.
- **Correction** : commit `1675e02` (couleur réglée sur la barre elle-même).
- **Nouveau test** : `a11y.spec.ts`, réussi le 06/12/2026. **Régression** : F 75 / 75 et U 82 / 82 réussis.

### ANO-002 — Débordement horizontal sur téléphone
- **Test concerné** : F02. **Date** : 06/12/2026. **Détectée par** : M4, `responsive.spec.ts`. **Gravité** : majeure.
- **Étapes** : 1) écran de 360 px ; 2) se connecter comme étudiant ; 3) mesurer la page dès l'affichage des données.
- **Obtenu** : page de **429 px** de large pour un écran de 360. **Attendu** : au plus 360 px.
- **Cause** : tant que la police d'icônes n'est pas chargée, le nom de l'icône s'affiche en texte (`notifications_unread`). L'icône qui portait le badge laissait déborder ce texte.
- **Correction** : commit `1675e02` (badge déplacé sur le lien, icônes contenues dans leur boîte).
- **Nouveau test** : `responsive.spec.ts` sur les 4 écrans, réussi le 06/12/2026. **Régression** : F 75 / 75 et U 82 / 82 réussis.

### ANO-003 — Noms accessibles absents sur téléphone
- **Test concerné** : N9 (axe-core, règles `link-name` et `button-name`). **Date** : 06/12/2026. **Détectée par** : M4. **Gravité** : majeure (lecteurs d'écran).
- **Obtenu** : sur téléphone, le lien d'accueil et le menu utilisateur n'ont plus de nom, car leur texte était masqué par `display: none`. **Attendu** : un nom lu par les lecteurs d'écran.
- **Correction** : commit `1675e02` (texte masqué visuellement, mais toujours lu).
- **Nouveau test** : `a11y.spec.ts` (projet mobile), réussi. **Régression** : F 75 / 75.

### ANO-004 — Réponses des services M2 non conformes au contrat (corrigée le 11/12/2026)
- **Test concerné** : A01 et toutes les réponses d'erreur. **Date** : 06/12/2026. **Détectée par** : M4, `contract_smoke.py`. **Gravité** : majeure (le tableau de bord ne pouvait pas lire une liste vide).
- **Obtenu** : erreurs au format `ApiError` au lieu de `Problem` ; page Spring brute au lieu de `{content, page}` ; dates sans fuseau horaire. **Attendu** : formats du contrat (CONVENTIONS §3, §5, §7).
- **Correction** : à faire par M2 (écarts M2-1, M2-3, M2-4). En attendant, le front convertit ces formats à son entrée (`legacy-compat.interceptor.ts`, avec tests unitaires).
- **Nouveau test** : `contract_smoke.py` relancé le 11/12/2026 sur la pile complète : format conforme 35 / 35. L'adaptateur `legacy-compat.interceptor.ts` a été retiré du front. Voir [`membre-2/rapport-tests.md`](membre-2/rapport-tests.md).

### ANO-005 — Validation en 400 et messages en anglais (corrigée le 11/12/2026)
- **Test concerné** : N3. **Détectée par** : M4, `contract_smoke.py`. **Gravité** : mineure.
- **Obtenu** : profil incomplet → **400** avec `must not be blank`. **Attendu** : **422** et messages en français, affichés tels quels sous les champs.
- **Correction** : M2 (M2-2, M2-8). **Nouveau test** : N3 renvoie 422 avec « Le prénom est obligatoire. » (`StudentControllerContractTest`, `contract_smoke.py`).

### ANO-006 — 401 sans corps (corrigée le 11/12/2026)
- **Test concerné** : S01. **Gravité** : mineure. **Obtenu** : 401 au bon code, mais sans corps `Problem`.
- **Correction** : M2 (M2-7, `SecurityProblemHandlers`). **Nouveau test** : 401 avec un `Problem` `UNAUTHORIZED` (`*ControllerContractTest`, `contract_smoke.py`).

### ANO-007 — Base de M2 non initialisée sous Windows (corrigée)
- **Détectée par** : M4, au lancement de la pile d'intégration. **Gravité** : bloquante pour un développeur sous Windows.
- **Obtenu** : `01-init-member2.sh: cannot execute: required file not found` ; schémas et utilisateurs non créés.
- **Cause** : le script shell est extrait avec des fins de ligne Windows (CRLF).
- **Correction** : `.gitattributes` (`*.sh` et `*.sql` en LF). Depuis le 11/12/2026, les schémas de M2 sont créés par `infra/postgres/init-schemas.sql` de la pile commune ; le script de M2 n'est plus utilisé.

### ANO-008 — Icônes de la barre grises et badge sans nombre
- **Test concerné** : maquettes (captures). **Date** : 06/12/2026. **Détectée par** : M4, à la relecture des captures. **Gravité** : mineure.
- **Obtenu** : cloche et bouton menu gris foncé sur bleu ; badge réduit à un point. **Attendu** : icônes blanches, nombre de notifications visible.
- **Correction** : commit `38fe240`. **Régression** : F 75 / 75 et U 82 / 82 réussis ; captures régénérées.

### ANO-009 — Échec intermittent de l'audit d'accessibilité (test)
- **Test concerné** : N9. **Détectée par** : M4 (échec 1 fois sur 3 environ). **Gravité** : mineure (le test, pas l'application).
- **Cause** : axe ne reconnaît une icône de police qu'une fois la police chargée ; avant, il prend `manage_accounts` pour du texte visible (`label-content-name-mismatch`).
- **Correction** : commit `38fe240` (le test attend le chargement de la police). **Nouveau test** : 3 passages consécutifs à 18 / 18.

## 4. Régression

Après chaque correction, on rejoue le test échoué, puis toute la suite déjà réussie.

| Date | Après | Unitaire interface | Acceptation (E2E) | Accessibilité |
|---|---|---|---|---|
| 06/12/2026 | 1er passage E2E | 82 / 82 | 57 / 75 | 3 défauts relevés |
| 06/12/2026 | ANO-001, ANO-002, ANO-003 (`1675e02`) | 82 / 82 | 75 / 75 | 18 / 18 |
| 06/12/2026 | ANO-008, ANO-009 (`38fe240`) | 82 / 82 | 75 / 75 | 18 / 18, trois fois de suite |
| 07/12/2026 | Pages Connexion et Création de compte (lot M1, étape 4) | 97 / 97 | 97 / 97 (+ 3 / 3 sur la pile réelle) | 20 / 20 |
| 07/12/2026 | Intégration de bout en bout, M2 en RS256 (lot M1, étape 5) | 103 / 103 | 97 / 97 (+ 5 / 5 sur la pile réelle) | 20 / 20 |
| 07/12/2026 | Production HTTPS et retour arrière (lot M1, étape 7) | 103 / 103 | 97 / 97 (+ 4 / 4 en HTTPS sur la pile de production) | 20 / 20 |
| 07/12/2026 | Sécurité S01 à S04 et charge P01 à travers la Gateway (lot M1, étape 8) | 103 / 103 | 97 / 97 | 20 / 20 ; S01-S04 : 35 / 35 ; P01 : réussi |
| 11/12/2026 | Intégration des services M2 et des écrans M2 ; ANO-004 à ANO-007 | 128 / 128 | 137 / 137 (+ 6 / 6 sur la pile réelle) | 32 / 32 ; S01-S04 : 35 / 35 |

## 5. Rejouer les tests

```powershell
cd frontend/front-App
npm run test:ci                                        # unitaire
npm run e2e ; npm run e2e:summary                      # acceptation et accessibilité, résumé dans docs/tests
npm run e2e:report                                     # captures et traces de chaque test
npm run e2e:real                                       # pile réelle : .\infra\integration\start.ps1 puis npm run start:gateway
cd ../../docs/api ; npm run lint                       # contrat
cd ../.. ; .\infra\integration\start.ps1               # services réels de M2
python docs/api/scripts/contract_smoke.py --report docs/tests/conformite-contrat-M2.md
python docs/api/scripts/contract_smoke.py --scenario security --gateway http://localhost:8080 --report docs/tests/securite-S01-S04.md   # S01 à S04
.\tests-perf\run-p01.ps1                               # P01 : 500 utilisateurs (k6 dans Docker)
```
