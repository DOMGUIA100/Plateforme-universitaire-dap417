import { inject, isDevMode } from '@angular/core';
import { Routes } from '@angular/router';

import { authenticatedGuard, roleGuard } from './core/auth/auth.guards';
import { guestGuard } from './core/auth/guest.guard';
import { SessionService } from './core/auth/session.service';
import { homePathFor } from './core/layout/navigation';
import { StatusPage } from './shared/ui/status-page/status-page';
import { unsavedChangesGuard } from './core/forms/unsaved-changes';

export const routes: Routes = [
  {
    path: 'connexion',
    title: 'Connexion',
    canMatch: [guestGuard],
    loadComponent: () => import('./features/auth/login/login-page').then((m) => m.LoginPage),
  },
  {
    path: 'inscription',
    title: 'Créer un compte',
    canMatch: [guestGuard],
    loadComponent: () =>
      import('./features/auth/register/register-page').then((m) => m.RegisterPage),
  },
  {
    path: 'mot-de-passe-oublie',
    title: 'Mot de passe oublié',
    canMatch: [guestGuard],
    loadComponent: () =>
      import('./features/auth/password/forgot-password-page').then((m) => m.ForgotPasswordPage),
  },
  {
    // Ouvert depuis le lien reçu par e-mail, connecté ou non.
    path: 'mot-de-passe/nouveau',
    title: 'Nouveau mot de passe',
    loadComponent: () =>
      import('./features/auth/password/reset-password-page').then((m) => m.ResetPasswordPage),
  },
  {
    path: 'acces-refuse',
    title: 'Accès refusé',
    component: StatusPage,
    data: {
      icon: 'block',
      heading: 'Accès refusé',
      message: "Votre profil ne permet pas d'ouvrir cette page.",
    },
  },
  {
    path: '',
    loadComponent: () => import('./core/layout/shell/shell').then((m) => m.Shell),
    canMatch: [authenticatedGuard],
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: () => {
          const role = inject(SessionService).role();
          return role ? homePathFor(role) : '/connexion';
        },
      },
      {
        path: 'etudiant',
        canMatch: [roleGuard('STUDENT')],
        loadChildren: () =>
          import('./features/student/student.routes').then((m) => m.STUDENT_ROUTES),
      },
      {
        path: 'agent',
        loadChildren: () => import('./features/agent/agent.routes').then((m) => m.AGENT_ROUTES),
      },
      {
        path: 'compte/mot-de-passe',
        title: 'Changer mon mot de passe',
        loadComponent: () =>
          import('./features/auth/password/change-password-page').then((m) => m.ChangePasswordPage),
        canDeactivate: [unsavedChangesGuard],
      },
      {
        // Catalogue des composants partagés : développement uniquement.
        path: 'composants',
        title: 'Composants partagés',
        canMatch: [() => isDevMode()],
        loadComponent: () =>
          import('./features/dev/components-demo/components-demo').then((m) => m.ComponentsDemo),
      },
      {
        path: 'admin',
        canMatch: [roleGuard('ADMIN')],
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.ADMIN_ROUTES),
      },
    ],
  },
  {
    path: '**',
    title: 'Page introuvable',
    component: StatusPage,
    data: {
      icon: 'search_off',
      heading: 'Page introuvable',
      message: "L'adresse demandée n'existe pas ou a été déplacée.",
    },
  },
];
