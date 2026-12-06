import { Routes } from '@angular/router';

/** Espace administration (rôle ADMIN, contrôlé par app.routes.ts). */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'comptes' },
  {
    path: 'comptes',
    title: 'Comptes et rôles',
    loadComponent: () => import('./accounts/accounts-page').then((m) => m.AccountsPage),
  },
  {
    path: 'sante',
    title: 'Santé des services',
    loadComponent: () => import('./health/health-page').then((m) => m.HealthPage),
  },
];
