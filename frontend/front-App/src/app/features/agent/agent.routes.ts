import { Routes } from '@angular/router';

import { roleGuard } from '../../core/auth/auth.guards';
import { placeholderRoute } from '../../shared/ui/page-placeholder/placeholder-route';

/** Espaces des agents : chaque écran a ses propres rôles (mêmes règles que le contrat d'API). */
export const AGENT_ROUTES: Routes = [
  placeholderRoute({
    path: 'inscriptions',
    title: "Demandes d'inscription",
    owner: 'M2',
    canMatch: [roleGuard('INSCRIPTION_AGENT', 'ADMIN')],
    apis: [
      'GET /api/enrollments',
      'PATCH /api/enrollments/{id}/take',
      'PATCH /api/enrollments/{id}/decide',
      'PATCH /api/students/documents/{documentId}/review',
    ],
  }),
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
