import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { AuthApi, sessionFromAuthResponse } from './auth-api';
import { FormDrafts } from '../forms/drafts';
import { SessionService } from './session.service';

/** Le bandeau s'affiche quand il reste moins de 2 minutes. */
export const WARN_BEFORE_MS = 2 * 60_000;
const TICK_MS = 5_000;

/**
 * Prévient avant l'expiration de la session (jeton de 15 min) et propose de rester connecté.
 * Sans réaction, la session expirée renvoie vers la connexion, avec retour à la page en cours :
 * un formulaire n'est pas perdu sans avertissement.
 */
@Component({
  selector: 'app-session-expiry',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (remaining(); as ms) {
      <div
        class="banner"
        role="alertdialog"
        aria-labelledby="session-expiry-text"
        data-testid="session-expiry"
      >
        <mat-icon aria-hidden="true">timer</mat-icon>
        <p id="session-expiry-text">
          Votre session expire dans <strong>{{ format(ms) }}</strong>. Restez connecté pour ne pas
          perdre votre travail.
        </p>
        <button
          mat-flat-button
          type="button"
          (click)="stay()"
          [disabled]="renewing()"
          data-testid="session-stay"
        >
          Rester connecté
        </button>
        <button mat-button type="button" (click)="leave()">Se déconnecter</button>
      </div>
    }
    @if (failed()) {
      <p class="visually-hidden" role="alert">La session n'a pas pu être prolongée.</p>
    }
  `,
  styles: `
    .banner {
      position: fixed;
      left: 50%;
      bottom: 16px;
      z-index: 1000;
      transform: translateX(-50%);
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      max-width: min(720px, calc(100vw - 32px));
      padding: 12px 16px;
      border-radius: 12px;
      background: var(--mat-sys-inverse-surface);
      color: var(--mat-sys-inverse-on-surface);
      box-shadow: var(--mat-sys-level3);
    }
    p {
      flex: 1 1 260px;
      margin: 0;
    }
    button[mat-button] {
      color: var(--mat-sys-inverse-primary);
    }
  `,
})
export class SessionExpiry {
  private readonly session = inject(SessionService);
  private readonly api = inject(AuthApi);
  private readonly router = inject(Router);
  private readonly drafts = inject(FormDrafts);

  private readonly now = signal(Date.now());
  protected readonly renewing = signal(false);
  protected readonly failed = signal(false);

  /** Millisecondes restantes quand il faut prévenir, sinon `null`. */
  protected readonly remaining = computed(() => {
    const session = this.session.session();
    if (!session) {
      return null;
    }
    const left = session.expiresAt - this.now();
    return left > 0 && left <= WARN_BEFORE_MS ? left : null;
  });

  constructor() {
    const timer = setInterval(() => this.tick(), TICK_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Avance l'horloge ; une session expirée renvoie vers la connexion (retour à la page en cours). */
  tick(now: number = Date.now()): void {
    this.now.set(now);
    const session = this.session.session();
    if (session && session.expiresAt <= now) {
      const retour = this.router.url;
      this.drafts.saveAllForExpiry();
      this.session.end();
      void this.router.navigate(['/connexion'], { queryParams: { expiree: 1, retour } }).then(
        () => this.drafts.expiryHandled(),
        () => this.drafts.expiryHandled(),
      );
    }
  }

  protected format(ms: number): string {
    const seconds = Math.ceil(ms / 1000);
    const minutes = Math.floor(seconds / 60);
    const rest = seconds % 60;
    return minutes > 0 ? `${minutes} min ${String(rest).padStart(2, '0')} s` : `${rest} s`;
  }

  async stay(): Promise<void> {
    this.renewing.set(true);
    this.failed.set(false);
    try {
      const response = await firstValueFrom(this.api.refresh());
      const current = this.session.session();
      const renewed = sessionFromAuthResponse(response);
      // Le nom affiché vient de la session en cours (la réponse ne le contient pas toujours).
      this.session.start(
        current ? { ...renewed, displayName: current.displayName || renewed.displayName } : renewed,
      );
      this.now.set(Date.now());
    } catch {
      this.failed.set(true);
    } finally {
      this.renewing.set(false);
    }
  }

  protected leave(): void {
    this.session.end();
    void this.router.navigateByUrl('/connexion');
  }
}
