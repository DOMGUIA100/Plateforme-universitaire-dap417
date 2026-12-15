import { Routes } from '@angular/router';

import { roleGuard } from '../../core/auth/auth.guards';
import { unsavedChangesGuard } from '../../core/forms/unsaved-changes';

/** Espaces des agents : chaque écran a ses propres rôles (mêmes règles que le contrat d'API). */
export const AGENT_ROUTES: Routes = [
  {
    path: 'a-traiter',
    title: 'À traiter',
    canMatch: [roleGuard('INSCRIPTION_AGENT', 'FINANCE_AGENT', 'ADMIN')],
    loadComponent: () => import('./inbox/inbox-page').then((m) => m.InboxPage),
  },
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
        canDeactivate: [unsavedChangesGuard],
      },
    ],
  },
  {
    path: 'paiements',
    title: 'Paiements',
    canMatch: [roleGuard('FINANCE_AGENT', 'ADMIN')],
    loadComponent: () => import('./payments/agent-payments-page').then((m) => m.AgentPaymentsPage),
  },
  {
    path: 'alertes',
    title: 'Alertes financières',
    canMatch: [roleGuard('FINANCE_AGENT', 'ADMIN')],
    loadComponent: () => import('./alerts/alerts-page').then((m) => m.AlertsPage),
  },
  {
    path: 'notes',
    title: 'Saisie des notes',
    canMatch: [roleGuard('ACADEMIC_AGENT')],
    loadComponent: () => import('./grades/grades-page').then((m) => m.GradesPage),
  },
  {
    path: 'publication',
    title: 'Publication des notes',
    canMatch: [roleGuard('ACADEMIC_AGENT')],
    loadComponent: () => import('./publication/publication-page').then((m) => m.PublicationPage),
  },
];
