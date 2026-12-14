import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** Durée d'affichage de « Connexion rétablie ». */
export const BACK_ONLINE_MS = 4000;

/**
 * Amélioration 26 : prévient quand le navigateur perd le réseau (fréquent en données mobiles), au lieu de laisser
 * les actions échouer avec un message technique, puis confirme le retour de la connexion.
 */
@Component({
  selector: 'app-connection-status',
  imports: [MatIconModule],
  template: `
    @if (offline()) {
      <div class="banner offline" role="alert" data-testid="offline-banner">
        <mat-icon aria-hidden="true">cloud_off</mat-icon>
        <p>
          <strong>Vous êtes hors connexion.</strong>
          Vos envois échoueront tant que la connexion n'est pas revenue ; ce qui est affiché reste consultable.
        </p>
      </div>
    } @else if (backOnline()) {
      <div class="banner online" role="status" data-testid="online-banner">
        <mat-icon aria-hidden="true">cloud_done</mat-icon>
        <p>Connexion rétablie.</p>
      </div>
    }
  `,
  styles: `
    .banner {
      position: fixed;
      top: 8px;
      left: 50%;
      z-index: 1100;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 10px;
      max-width: min(640px, calc(100vw - 32px));
      padding: 10px 16px;
      border-radius: 12px;
      box-shadow: var(--mat-sys-level3);
    }
    .offline {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    .online {
      background: var(--mat-sys-inverse-surface);
      color: var(--mat-sys-inverse-on-surface);
    }
    p {
      margin: 0;
    }
    @media print {
      .banner {
        display: none;
      }
    }
  `,
})
export class ConnectionStatus {
  private readonly window = inject(DOCUMENT).defaultView;

  protected readonly offline = signal(this.window ? !this.window.navigator.onLine : false);
  protected readonly backOnline = signal(false);
  private timer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    const win = this.window;
    if (!win) {
      return;
    }
    const goOffline = () => {
      clearTimeout(this.timer);
      this.backOnline.set(false);
      this.offline.set(true);
    };
    const goOnline = () => {
      if (!this.offline()) {
        return;
      }
      this.offline.set(false);
      this.backOnline.set(true);
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.backOnline.set(false), BACK_ONLINE_MS);
    };
    win.addEventListener('offline', goOffline);
    win.addEventListener('online', goOnline);
    inject(DestroyRef).onDestroy(() => {
      win.removeEventListener('offline', goOffline);
      win.removeEventListener('online', goOnline);
      clearTimeout(this.timer);
    });
  }
}
