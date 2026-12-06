import { Component, inject, isDevMode } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';

import { demoSession, demoUserLabel } from '../../../core/auth/demo-session';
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

  protected label(role: Role): string {
    return demoUserLabel(role);
  }

  protected signInAs(role: Role): void {
    this.session.start(demoSession(role));
    void this.router.navigateByUrl(homePathFor(role));
  }
}
