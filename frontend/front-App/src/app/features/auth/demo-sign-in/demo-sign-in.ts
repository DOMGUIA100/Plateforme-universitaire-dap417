import { Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';

import { demoSession, demoUserLabel } from '../../../core/auth/demo-session';
import { signDevToken } from '../../../core/auth/dev-jwt';
import { safeReturnUrl } from '../../../core/auth/return-url';
import { ROLES, Role } from '../../../core/auth/role';
import { SessionService } from '../../../core/auth/session.service';
import { homePathFor } from '../../../core/layout/navigation';

/**
 * Connexion de démonstration, affichée sous le formulaire EN DÉVELOPPEMENT UNIQUEMENT
 * (jamais dans le build de production) : ouvre une session par rôle sans service
 * Authentification, pour travailler avec le serveur simulé (Prism) et les tests de bout en bout.
 */
@Component({
  selector: 'app-demo-sign-in',
  imports: [MatButtonModule],
  template: `
    <section class="demo" aria-labelledby="demo-title">
      <h2 id="demo-title">Connexion de démonstration</h2>
      <p>Développement uniquement : ouvrir une session par rôle, sans service Authentification.</p>
      <div class="roles">
        @for (role of roles; track role) {
          <button
            mat-stroked-button
            type="button"
            [disabled]="signingIn()"
            (click)="signInAs(role)"
            [attr.data-testid]="'demo-login-' + role"
          >
            {{ label(role) }}
          </button>
        }
      </div>
    </section>
  `,
  styles: `
    .demo {
      margin-top: 16px;
      padding-top: 16px;
      border-top: 1px solid var(--mat-sys-outline-variant);
    }
    h2 {
      margin: 0 0 4px;
      font: var(--mat-sys-title-small);
    }
    p {
      margin: 0 0 12px;
      font: var(--mat-sys-body-small);
      color: var(--mat-sys-on-surface-variant);
    }
    .roles {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  `,
})
export class DemoSignIn {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  readonly returnUrl = input<string>();

  protected readonly roles = ROLES;
  protected readonly signingIn = signal(false);

  protected label(role: Role): string {
    return demoUserLabel(role);
  }

  /** Vrai JWT HS256 signé avec la clé de développement (accepté par le serveur simulé). */
  protected async signInAs(role: Role): Promise<void> {
    this.signingIn.set(true);
    try {
      const session = demoSession(role);
      this.session.start({ ...session, accessToken: await signDevToken(session) });
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()) ?? homePathFor(role));
    } finally {
      this.signingIn.set(false);
    }
  }
}
