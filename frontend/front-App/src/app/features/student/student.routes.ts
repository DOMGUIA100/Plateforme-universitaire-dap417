import { Routes } from '@angular/router';

import { placeholderRoute } from '../../shared/ui/page-placeholder/placeholder-route';

/** Espace étudiant (rôle STUDENT, contrôlé par app.routes.ts). */
export const STUDENT_ROUTES: Routes = [
  {
    path: '',
    pathMatch: 'full',
    title: 'Tableau de bord',
    loadComponent: () => import('./dashboard/student-dashboard').then((m) => m.StudentDashboard),
  },
  {
    path: 'profil',
    title: 'Mon profil',
    loadComponent: () => import('./profile/profile-page').then((m) => m.ProfilePage),
  },
  {
    path: 'pieces',
    title: 'Mes pièces',
    loadComponent: () => import('./documents/documents-page').then((m) => m.DocumentsPage),
  },
  {
    path: 'inscription',
    title: "Demande d'inscription",
    loadComponent: () => import('./enrollment/enrollment-page').then((m) => m.EnrollmentPage),
  },
  {
    path: 'dossier',
    title: 'Mon dossier',
    loadComponent: () => import('./dossier/dossier-page').then((m) => m.DossierPage),
  },
  placeholderRoute({
    path: 'paiements',
    title: 'Paiements',
    owner: 'M3',
    apis: ['POST /api/payments', 'GET /api/payments/my', 'GET /api/payments/{id}'],
  }),
  placeholderRoute({
    path: 'resultats',
    title: 'Résultats',
    owner: 'M3',
    apis: ['GET /api/results/my'],
  }),
  {
    path: 'notifications',
    title: 'Notifications',
    loadComponent: () =>
      import('../notifications/notifications-page/notifications-page').then((m) => m.NotificationsPage),
  },
];
