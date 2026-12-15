import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router, RouterLink } from '@angular/router';

import { ROLE_LABELS, Role, isRole } from '../../../core/auth/role';
import { SessionService } from '../../../core/auth/session.service';
import { NAV_ITEMS, homePathFor } from '../../../core/layout/navigation';

/** Contexte transmis par le garde de rôle (état de navigation : l'adresse reste /acces-refuse). */
export interface AccessDeniedState {
  /** Adresse que l'utilisateur voulait ouvrir. */
  attempted: string;
  /** Rôles qui y ont droit. */
  required: Role[];
}

/** Qui contacter selon la page refusée : la personne qui peut réellement débloquer la situation. */
const CONTACTS: Record<Role, string> = {
  STUDENT: "le service de la scolarité, qui vérifie qu'un compte étudiant existe à votre nom",
  INSCRIPTION_AGENT:
    "l'administrateur de la plateforme (service informatique), qui attribue les rôles",
  FINANCE_AGENT: "l'administrateur de la plateforme (service informatique), qui attribue les rôles",
  ACADEMIC_AGENT:
    "l'administrateur de la plateforme (service informatique), qui attribue les rôles",
  ADMIN: "l'administrateur de la plateforme (service informatique)",
};

/**
 * Accès refusé explicite : quelle page, pour quels rôles, avec quel rôle on est connecté,
 * qui contacter, et deux sorties (retour à son espace, changer de compte).
 */
@Component({
  selector: 'app-access-denied-page',
  imports: [MatButtonModule, MatIconModule, RouterLink],
  template: `
    <main class="page" id="contenu">
      <mat-icon class="icon" aria-hidden="true">block</mat-icon>
      <h1>Accès refusé</h1>
      @if (context(); as ctx) {
        <p data-testid="denied-page">
          La page <strong>« {{ pageLabel() }} »</strong> est réservée
          {{ ctx.required.length > 1 ? 'aux profils' : 'au profil' }} :
          <strong>{{ requiredLabels() }}</strong>.
        </p>
      } @else {
        <p>Votre profil ne permet pas d'ouvrir cette page.</p>
      }
      @if (role(); as current) {
        <p data-testid="denied-role">
          Vous êtes connecté en tant que <strong>{{ roleLabel(current) }}</strong>
          @if (email()) {
            ({{ email() }})
          }
          .
        </p>
      }
      <div class="contact" data-testid="denied-contact">
        <mat-icon aria-hidden="true">support_agent</mat-icon>
        <p>
          <strong>Vous devriez y avoir accès ?</strong>
          Contactez {{ contact() }}. Indiquez-lui l'adresse de la page et votre adresse e-mail.
        </p>
      </div>
      <div class="actions">
        @if (role(); as current) {
          <a mat-flat-button [routerLink]="home()" data-testid="denied-home">
            <mat-icon>home</mat-icon>
            Retour à mon espace
          </a>
          <button
            mat-stroked-button
            type="button"
            (click)="switchAccount()"
            data-testid="denied-switch"
          >
            <mat-icon>switch_account</mat-icon>
            Changer de compte
          </button>
        } @else {
          <a mat-flat-button routerLink="/connexion">Se connecter</a>
        }
      </div>
    </main>
  `,
  styles: `
    .page {
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
      gap: 8px;
      min-height: 100dvh;
      padding: 24px;
      text-align: center;
    }
    .icon {
      width: 48px;
      height: 48px;
      font-size: 48px;
      color: var(--mat-sys-error);
    }
    h1 {
      font: var(--mat-sys-headline-medium);
      margin: 0;
    }
    p {
      max-width: 52ch;
      margin: 0;
    }
    .contact {
      display: flex;
      gap: 10px;
      align-items: flex-start;
      max-width: 56ch;
      margin-top: 8px;
      padding: 12px 16px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
      text-align: left;
    }
    .actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 12px;
    }
  `,
})
export class AccessDeniedPage {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  protected readonly context = computed<AccessDeniedState | null>(() => readState(this.router));
  protected readonly role = this.session.role;
  protected readonly email = computed(() => this.session.session()?.email ?? '');

  protected readonly pageLabel = computed(() => {
    const attempted = this.context()?.attempted.split(/[?#]/)[0] ?? '';
    const match = [...NAV_ITEMS]
      .filter((item) => attempted === item.path || attempted.startsWith(item.path + '/'))
      .sort((a, b) => b.path.length - a.path.length)[0];
    return match?.label ?? attempted;
  });

  protected readonly requiredLabels = computed(() =>
    (this.context()?.required ?? []).map((role) => ROLE_LABELS[role]).join(', '),
  );

  /** Page d'étudiant refusée à un agent : la scolarité ; sinon l'administrateur qui gère les rôles. */
  protected readonly contact = computed(() => {
    const required = this.context()?.required ?? [];
    const target: Role = required.includes('STUDENT') ? 'STUDENT' : (required[0] ?? 'ADMIN');
    return CONTACTS[target];
  });

  protected readonly home = computed(() => {
    const role = this.role();
    return role ? homePathFor(role) : '/connexion';
  });

  protected roleLabel(role: Role): string {
    return ROLE_LABELS[role];
  }

  protected switchAccount(): void {
    const retour = this.context()?.attempted;
    this.session.end();
    void this.router.navigate(['/connexion'], retour ? { queryParams: { retour } } : {});
  }
}

function readState(router: Router): AccessDeniedState | null {
  const state =
    router.getCurrentNavigation()?.extras.state ??
    router.lastSuccessfulNavigation()?.extras.state ??
    (typeof history !== 'undefined' ? history.state : null);
  const denied = (state as { denied?: unknown } | null)?.denied as
    Partial<AccessDeniedState> | undefined;
  if (!denied || typeof denied.attempted !== 'string' || !Array.isArray(denied.required)) {
    return null;
  }
  const required = denied.required.filter(isRole);
  return required.length > 0 ? { attempted: denied.attempted, required } : null;
}
