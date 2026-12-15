import { Component, computed, inject, input } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { SessionService } from '../../../core/auth/session.service';

/** Page pleine (accès refusé, page introuvable), hors du shell. Données fournies par la route. */
@Component({
  selector: 'app-status-page',
  imports: [MatIconModule, MatButtonModule, RouterLink],
  template: `
    <main class="page" id="contenu">
      <mat-icon class="icon" aria-hidden="true">{{ icon() }}</mat-icon>
      <h1>{{ heading() }}</h1>
      <p>{{ message() }}</p>
      <a mat-flat-button routerLink="/" data-testid="status-home">
        {{ signedIn() ? 'Retour à mon espace' : 'Aller à la connexion' }}
      </a>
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
      color: var(--mat-sys-primary);
    }
    h1 {
      font: var(--mat-sys-headline-medium);
      margin: 0;
    }
    p {
      max-width: 40ch;
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class StatusPage {
  readonly icon = input('info');
  readonly heading = input('');
  readonly message = input('');
  private readonly session = inject(SessionService);
  protected readonly signedIn = computed(
    () => this.session.session() !== null && this.session.isActive(),
  );
}
