import { Routes } from '@angular/router';

import { unsavedChangesGuard } from '../../core/forms/unsaved-changes';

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
    canDeactivate: [unsavedChangesGuard],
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
  {
    path: 'paiements',
    title: 'Paiements',
    loadComponent: () => import('./payments/payments-page').then((m) => m.PaymentsPage),
  },
  {
    path: 'resultats',
    title: 'Mes résultats',
    loadComponent: () => import('./results/results-page').then((m) => m.ResultsPage),
  },
  {
    path: 'attestation',
    title: "Attestation d'inscription",
    loadComponent: () => import('./certificate/certificate-page').then((m) => m.CertificatePage),
  },
  {
    path: 'aide',
    title: 'Aide',
    loadComponent: () => import('./help/help-page').then((m) => m.HelpPage),
  },
  {
    path: 'notifications/preferences',
    title: 'Mes préférences',
    loadComponent: () =>
      import('../notifications/email-preferences/email-preferences-page').then(
        (m) => m.EmailPreferencesPage,
      ),
    canDeactivate: [unsavedChangesGuard],
  },
  {
    path: 'notifications',
    title: 'Notifications',
    loadComponent: () =>
      import('../notifications/notifications-page/notifications-page').then(
        (m) => m.NotificationsPage,
      ),
  },
];
