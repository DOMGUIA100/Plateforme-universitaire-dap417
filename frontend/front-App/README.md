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

## Règles d'interface (cahier §11.2)

- **4 états** sur chaque écran qui appelle l'API : chargement, données, vide, erreur avec « Réessayer ». Le composant partagé arrive à l'étape 3.
- **Responsive dès 360 px** : menu latéral à partir de 768 px, tiroir en dessous.
- **Accessibilité** : `lang="fr"`, lien d'évitement, titre de page à chaque navigation, focus visible, icônes décoratives en `aria-hidden`.
- **Sélecteurs de test** : ajouter `data-testid` aux éléments que les tests E2E (Playwright) devront manipuler.
- Couleurs et typographie : jetons Material 3 (`var(--mat-sys-…)`), jamais de couleur en dur.
