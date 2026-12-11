import { Routes } from '@angular/router';

import { roleGuard } from '../../core/auth/auth.guards';
import { placeholderRoute } from '../../shared/ui/page-placeholder/placeholder-route';

/** Espaces des agents : chaque écran a ses propres rôles (mêmes règles que le contrat d'API). */
export const AGENT_ROUTES: Routes = [
  {
    path: 'inscriptions',
    canMatch: [roleGuard('INSCRIPTION_AGENT', 'ADMIN')],
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: "Demandes d'inscription",
        loadComponent: () =>
          import('./enrollments/enrollments-page').then((m) => m.AgentEnrollmentsPage),
      },
      {
        path: ':id',
        title: "Examen d'une demande",
        loadComponent: () =>
          import('./enrollment-detail/enrollment-detail-page').then((m) => m.EnrollmentDetailPage),
      },
    ],
  },
  placeholderRoute({
    path: 'paiements',
    title: 'Paiements',
    owner: 'M3',
    canMatch: [roleGuard('FINANCE_AGENT', 'ADMIN')],
    apis: ['GET /api/payments', 'PATCH /api/payments/{id}/offline-confirmation'],
  }),
  placeholderRoute({
    path: 'alertes',
    title: 'Alertes financières',
    owner: 'M3',
    canMatch: [roleGuard('FINANCE_AGENT', 'ADMIN')],
    apis: ['GET /api/payments/alerts'],
  }),
  placeholderRoute({
    path: 'notes',
    title: 'Saisie des notes',
    owner: 'M3',
    canMatch: [roleGuard('ACADEMIC_AGENT')],
    apis: ['POST /api/results', 'POST /api/results/import', 'GET /api/results/student/{userId}'],
  }),
  placeholderRoute({
    path: 'publication',
    title: 'Publication des notes',
    owner: 'M3',
    canMatch: [roleGuard('ACADEMIC_AGENT')],
    apis: ['PATCH /api/results/publication'],
  }),
];
