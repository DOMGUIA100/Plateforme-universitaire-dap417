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
  placeholderRoute({
    path: 'profil',
    title: 'Mon profil',
    owner: 'M2',
    apis: ['GET /api/students/me', 'POST /api/students/profile'],
  }),
  placeholderRoute({
    path: 'pieces',
    title: 'Mes pièces',
    owner: 'M2',
    apis: ['GET /api/students/{userId}/documents', 'POST /api/students/me/documents'],
  }),
  placeholderRoute({
    path: 'inscription',
    title: 'Inscription',
    owner: 'M2',
    apis: ['GET /api/formations', 'POST /api/enrollments'],
  }),
  placeholderRoute({
    path: 'dossier',
    title: 'Mon dossier',
    owner: 'M2',
    apis: ['GET /api/enrollments/my', 'GET /api/enrollments/{id}/history'],
  }),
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
