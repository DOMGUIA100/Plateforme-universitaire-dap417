import { Routes } from '@angular/router';

import { placeholderRoute } from '../../shared/ui/page-placeholder/placeholder-route';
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
  placeholderRoute({
    path: 'paiements',
    title: 'Paiements',
    owner: 'M3',
    message:
      "Le paiement en ligne (Mobile Money ou carte) arrive bientôt. En attendant, réglez vos frais à la caisse de l'université en donnant votre matricule : l'agent financier confirmera votre paiement et vous recevrez une notification.",
    alternative: { label: 'Suivre mon dossier', link: '/etudiant/dossier' },
    apis: ['POST /api/payments', 'GET /api/payments/my', 'GET /api/payments/{id}'],
  }),
  placeholderRoute({
    path: 'resultats',
    title: 'Résultats',
    owner: 'M3',
    message:
      'La consultation des notes en ligne arrive bientôt. Vous recevrez une notification dès que vos résultats seront publiés.',
    alternative: { label: 'Voir mes notifications', link: '/etudiant/notifications' },
    apis: ['GET /api/results/my'],
  }),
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
