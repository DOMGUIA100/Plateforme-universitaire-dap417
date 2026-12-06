import { Routes } from '@angular/router';

import { placeholderRoute } from '../../shared/ui/page-placeholder/placeholder-route';

/** Espace administration (rôle ADMIN, contrôlé par app.routes.ts). */
export const ADMIN_ROUTES: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'comptes' },
  placeholderRoute({
    path: 'comptes',
    title: 'Comptes et rôles',
    owner: 'M4',
    apis: ['GET /api/auth/users', 'PATCH /api/auth/users/{userId}/role'],
  }),
  placeholderRoute({
    path: 'sante',
    title: 'Santé des services',
    owner: 'M4',
    apis: ['GET /api/admin/services/health'],
  }),
];
