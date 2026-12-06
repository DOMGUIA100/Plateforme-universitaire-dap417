import { Routes } from '@angular/router';

import { placeholderRoute } from '../../shared/ui/page-placeholder/placeholder-route';

/** Espace étudiant (rôle STUDENT, contrôlé par app.routes.ts). */
export const STUDENT_ROUTES: Routes = [
  placeholderRoute({
    path: '',
    title: 'Tableau de bord',
    owner: 'M4',
    apis: ['GET /api/enrollments/my', 'GET /api/payments/my', 'GET /api/notifications/my'],
  }),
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
  placeholderRoute({
    path: 'notifications',
    title: 'Notifications',
    owner: 'M4',
    apis: ['GET /api/notifications/my', 'PATCH /api/notifications/{id}/read'],
  }),
];
