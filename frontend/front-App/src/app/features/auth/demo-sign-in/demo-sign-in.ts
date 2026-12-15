import { Component, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import {
  AuthApi,
  AuthResponse,
  jwtAlgorithm,
  sessionFromAuthResponse,
} from '../../../core/auth/auth-api';
import { demoSession, demoUserLabel } from '../../../core/auth/demo-session';
import { signDevToken } from '../../../core/auth/dev-jwt';
import { safeReturnUrl } from '../../../core/auth/return-url';
import { ROLES, Role } from '../../../core/auth/role';
import { Session, SessionService } from '../../../core/auth/session.service';
import { homePathFor } from '../../../core/layout/navigation';

/** Mot de passe des comptes de démonstration du service Authentification (AUTH_DEMO_PASSWORD, valeur de développement). */
export const DEMO_ACCOUNTS_PASSWORD = 'Demo2026!';

/**
 * Vrai si la réponse vient du service Authentification (pile réelle) : jeton RS256 et rôle demandé.
 * Le serveur simulé, lui, renvoie toujours l'exemple du contrat (HS256, compte étudiant).
 */
export function isRealDemoLogin(response: AuthResponse, role: Role): boolean {
  return jwtAlgorithm(response.accessToken) === 'RS256' && response.role === role;
}

/**
 * Connexion de démonstration, affichée sous le formulaire EN DÉVELOPPEMENT UNIQUEMENT
 * (jamais dans le build de production) : une session par rôle en un clic.
 * - Pile réelle (Gateway) : connexion au compte de démonstration du rôle, vrai jeton RS256.
 * - Serveur simulé (Prism) et tests : JWT HS256 signé avec la clé de développement.
 */
@Component({
  selector: 'app-demo-sign-in',
  imports: [MatButtonModule],
  template: `
    <section class="demo" aria-labelledby="demo-title">
      <h2 id="demo-title">Connexion de démonstration</h2>
      <p>
        Développement uniquement : ouvrir une session par rôle avec les comptes de démonstration.
      </p>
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
  private readonly authApi = inject(AuthApi);

  readonly returnUrl = input<string>();

  protected readonly roles = ROLES;
  protected readonly signingIn = signal(false);

  protected label(role: Role): string {
    return demoUserLabel(role);
  }

  protected async signInAs(role: Role): Promise<void> {
    this.signingIn.set(true);
    try {
      this.session.start((await this.realSession(role)) ?? (await devSession(role)));
      await this.router.navigateByUrl(safeReturnUrl(this.returnUrl()) ?? homePathFor(role));
    } finally {
      this.signingIn.set(false);
    }
  }

  /** Pile réelle : le service Authentification connaît un compte de démonstration par rôle. */
  private async realSession(role: Role): Promise<Session | null> {
    try {
      const response = await firstValueFrom(
        this.authApi.login({ email: demoSession(role).email, password: DEMO_ACCOUNTS_PASSWORD }),
      );
      return isRealDemoLogin(response, role) ? sessionFromAuthResponse(response) : null;
    } catch {
      return null;
    }
  }
}

/** JWT HS256 signé avec la clé de développement (accepté par le serveur simulé). */
async function devSession(role: Role): Promise<Session> {
  const session = demoSession(role);
  return { ...session, accessToken: await signDevToken(session) };
}
