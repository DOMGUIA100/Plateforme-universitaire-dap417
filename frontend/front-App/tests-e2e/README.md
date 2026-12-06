# Tests de bout en bout (Playwright)

```powershell
npm run e2e          # tous les tests, ordinateur (1280 px) et mobile (360 × 640)
npm run e2e:ui       # mode interactif
npm run e2e:report   # rapport HTML du dernier passage (captures et traces de chaque test)
```

Playwright démarre lui-même le serveur simulé (Prism, port 4010) et le front sur le port **4400**, avec le proxy du serveur simulé. Un `npm start` ouvert sur le port 4200 n'est donc pas dérangé.

Les **pannes** sont simulées dans les tests avec `page.route()` : réponse 503 au format `Problem`, 401, 403, coupure réseau ou lenteur. Les tests ne dépendent donc d'aucun service réel.

## Organisation

- `support/pages.ts` : les **Page Objects**. Ils savent où cliquer et quoi lire, mais ne contiennent aucune assertion. Les sélecteurs sont des rôles ARIA ou des `data-testid`.
- `support/fixtures.ts` : la connexion par rôle (`signIn`), le `Problem` 503 de la Gateway (`unavailable`) et `breakApi`, qui coupe une route.
- Les assertions sont dans les fichiers `*.spec.ts`. Aucun test n'attend `networkidle`.

## Couverture

| Exigence ou scénario du cahier | Test |
|---|---|
| F01 — parcours étudiant (tableau de bord : demande, paiements, notifications) | `student.spec.ts` |
| F02 — affichage sans défilement horizontal à 360 px, menu replié sur téléphone | `responsive.spec.ts` (projets ordinateur et mobile) |
| Scénario 3 — double clic : une seule requête envoyée | `student.spec.ts` (marquage d'une notification) |
| Scénario 7 / N6 — service arrêté : erreur limitée à sa carte, « Réessayer » | `student.spec.ts`, `admin.spec.ts` |
| Scénario 8 — accès refusé, côté front (garde) et côté service (403) | `auth.spec.ts` |
| Session expirée (401), déconnexion, page d'accueil de chaque rôle | `auth.spec.ts` |
| Réseau coupé, réponse lente (état de chargement) | `student.spec.ts` |
| Administration : comptes, changement de rôle, santé des services | `admin.spec.ts` |
| Accessibilité WCAG 2.1 AA (axe-core) sur chaque écran, l'état d'erreur et la boîte de dialogue | `a11y.spec.ts` |

Le parcours F01 complet, avec le paiement refusé à 50 001 FCFA, sera ajouté quand les écrans de paiement de M3 remplaceront les écrans provisoires.

## Preuves

Chaque test garde sa capture d'écran et sa trace dans `tests-e2e/results/`. Le rapport HTML est dans `tests-e2e/report/`, et le résultat de chaque audit axe y est joint (`axe-resultats.json`). Ces dossiers ne sont pas versionnés : les preuves retenues sont copiées dans `docs/tests/` pour le rapport de tests.
