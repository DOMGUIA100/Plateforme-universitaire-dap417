# Interface Web — Plateforme universitaire (Angular 21)

Responsable du socle d'interface : M4. Chaque membre ajoute ses écrans dans son espace (`features/`).

## Lancer

```powershell
npm install
npm start               # interface sur http://localhost:4200, API simulée (Prism, port 4010)
npm run start:gateway   # interface branchée sur la vraie Gateway (port 8080)
```

Le serveur simulé se lance à part, depuis `docs/api` : `npm run mock` (voir `docs/api/README.md`).

En développement, la page `/connexion` propose un profil de démonstration par rôle. Elle sera remplacée par la vraie connexion de M1.

## Vérifier

```powershell
npm run test:ci   # tests unitaires (Vitest)
npm run build     # build de production (budgets de taille vérifiés)
```

## Organisation

```
src/app/
  core/auth/        session, rôles, gardes, intercepteur (M1 y branche la vraie connexion)
  core/layout/      shell responsive, menu par rôle, titre des pages (M4)
  shared/ui/        composants réutilisables (M4) : écran provisoire, page d'état…
  features/
    auth/           connexion (M1)
    student/        espace étudiant (M2, M3, M4)
    agent/          espaces des agents (M2, M3)
    admin/          administration (M4)
```

## Ajouter un écran

1. Créer le composant dans l'espace concerné, par exemple `features/student/dossier/dossier.ts`.
2. Dans le fichier `*.routes.ts` de l'espace, remplacer le `placeholderRoute(...)` correspondant par :
   `{ path: 'dossier', title: 'Mon dossier', loadComponent: () => import('./dossier/dossier').then((m) => m.Dossier) }`.
3. Garder le même chemin et les mêmes rôles : `navigation.spec.ts` échoue si le menu et les gardes ne correspondent plus.

## Composants partagés (`shared/ui`)

Catalogue vivant : en développement, menu utilisateur → **Composants (démo)** (`/composants`). Chacun des 4 états s'y déclenche sans backend.

| Composant | Usage |
|---|---|
| `<app-async-state>` | **Obligatoire** autour de toute donnée chargée depuis l'API : chargement, données, vide, erreur avec « Réessayer » |
| `<app-responsive-table>` | Listes : tableau sur ordinateur, fiches sous 768 px, pagination à 20 lignes |
| `<app-status-badge>` | Tout statut du contrat (`SOUMIS`, `CONFIRME`, `NON_CONFORME`…) : libellé français et couleur |
| `<app-enrollment-timeline>` | Progression du dossier : Soumis → Vérification → Décision |
| `<app-empty-state>` | État vide hors d'`app-async-state` |
| `toUserError(err)` | Erreur HTTP → titre et message à afficher (formulaires, notifications) ; jamais de détail technique |

Écran type, avec `httpResource` :

```ts
// features/student/payments/payments.ts
protected readonly pageIndex = signal(0);
protected readonly payments = httpResource<Page<Payment>>(
  () => `/api/payments/my?page=${this.pageIndex()}&size=20`,
);
```

```html
<app-async-state [resource]="payments" emptyTitle="Aucun paiement" emptyMessage="Vos paiements apparaîtront ici.">
  <a mat-flat-button routerLink="/etudiant/inscription" emptyAction>Payer mes frais</a>

  <ng-template [appAsyncData]="payments" let-page>
    <app-responsive-table caption="Mes paiements" [rows]="page.content" [page]="page.page"
                          (pageChange)="pageIndex.set($event)">
      <ng-template appColumn="Référence" [appColumnOf]="page.content" primary let-p>{{ p.paymentRef }}</ng-template>
      <ng-template appColumn="Montant" [appColumnOf]="page.content" numeric let-p>{{ p.amount | currency }}</ng-template>
      <ng-template appColumn="Statut" [appColumnOf]="page.content" let-p>
        <app-status-badge [status]="p.status" />
      </ng-template>
    </app-responsive-table>
  </ng-template>
</app-async-state>
```

`[appColumnOf]` et `[appAsyncData]` servent uniquement à typer la variable du gabarit (`p`, `page`) : le compilateur vérifie alors les noms de champs.

## Règles d'interface (cahier §11.2)

- **4 états** sur chaque écran qui appelle l'API : chargement, données, vide, erreur avec « Réessayer » — via `<app-async-state>`.
- **Responsive dès 360 px** : menu latéral à partir de 768 px, tiroir en dessous.
- **Accessibilité** : `lang="fr"`, lien d'évitement, titre de page à chaque navigation, focus visible, icônes décoratives en `aria-hidden`.
- **Sélecteurs de test** : ajouter `data-testid` aux éléments que les tests E2E (Playwright) devront manipuler.
- Couleurs et typographie : jetons Material 3 (`var(--mat-sys-…)`), jamais de couleur en dur.
