import { Component, inject, input, isDevMode, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';

import { demoSession, demoUserLabel } from '../../../core/auth/demo-session';
import { signDevToken } from '../../../core/auth/dev-jwt';
import { ROLES, Role } from '../../../core/auth/role';
import { SessionService } from '../../../core/auth/session.service';
import { homePathFor } from '../../../core/layout/navigation';
import { APP_NAME } from '../../../core/layout/page-title.strategy';

/**
 * Connexion provisoire, en développement uniquement : choisir un rôle de démonstration
 * pour parcourir l'interface avec le serveur simulé. Remplacée par la page de M1.
 */
@Component({
  selector: 'app-demo-login',
  imports: [MatCardModule, MatButtonModule, MatIconModule],
  template: `
    <main class="page" id="contenu">
      <mat-card class="card" appearance="outlined">
        <mat-card-header>
          <mat-card-title><h1>{{ appName }}</h1></mat-card-title>
          <mat-card-subtitle>Connexion de démonstration</mat-card-subtitle>
        </mat-card-header>
        <mat-card-content>
          @if (expiree()) {
            <p class="notice" role="alert" data-testid="session-expired">
              Votre session a expiré. Reconnectez-vous pour continuer.
            </p>
          }
          @if (devMode) {
            <p>
              En attendant la page de connexion (M1), choisissez un profil pour parcourir
              l'interface avec le serveur simulé.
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
          } @else {
            <p>La connexion n'est pas encore disponible.</p>
          }
        </mat-card-content>
      </mat-card>
    </main>
  `,
  styles: `
    .page {
      display: grid;
      place-items: center;
      min-height: 100dvh;
      padding: 16px;
      background: var(--mat-sys-surface-container-low);
    }
    .card {
      width: min(100%, 440px);
    }
    h1 {
      margin: 0;
      font: var(--mat-sys-headline-small);
    }
    .notice {
      padding: 12px;
      border-radius: 8px;
      background: var(--app-warning-container);
      color: var(--app-on-warning-container);
    }
    .roles {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
  `,
})
export class DemoLogin {
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);

  protected readonly appName = APP_NAME;
  protected readonly devMode = isDevMode();
  protected readonly roles = ROLES;
  protected readonly signingIn = signal(false);

  /** Paramètres posés par l'intercepteur après un 401 (liaison des paramètres d'URL). */
  readonly expiree = input<string>();
  readonly retour = input<string>();

  protected label(role: Role): string {
    return demoUserLabel(role);
  }

  /**
   * Le jeton est un vrai JWT HS256 signé avec la clé de développement :
   * les services réels l'acceptent comme celui que délivrera M1.
   */
  protected async signInAs(role: Role): Promise<void> {
    this.signingIn.set(true);
    try {
      const session = demoSession(role);
      this.session.start({ ...session, accessToken: await signDevToken(session) });
      await this.router.navigateByUrl(safeReturnUrl(this.retour()) ?? homePathFor(role));
    } finally {
      this.signingIn.set(false);
    }
  }
}

/** N'accepte qu'un chemin interne (`/…`), jamais une adresse externe (`//site`, `https:`). */
export function safeReturnUrl(value: string | undefined): string | null {
  if (!value || !value.startsWith('/') || value.startsWith('//') || value.startsWith('/connexion')) {
    return null;
  }
  return value;
}
