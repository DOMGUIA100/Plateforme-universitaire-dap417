import { HttpInterceptorFn } from '@angular/common/http';
import { Component, Injectable, computed, inject, signal } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { finalize } from 'rxjs';

/** Au-delà de ce délai, une requête est « lente » : l'utilisateur est prévenu qu'elle continue. */
export const SLOW_AFTER_MS = 5_000;

const MUTATIONS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Requêtes en cours trop longues. Distingue un chargement lent (lecture) d'un envoi lent (écriture),
 * pour qui le conseil est différent : ne pas recliquer, le premier envoi est toujours en cours.
 */
@Injectable({ providedIn: 'root' })
export class SlowRequests {
  private readonly slow = signal<ReadonlyMap<number, string>>(new Map());
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private next = 0;

  readonly active = computed(() => this.slow().size > 0);
  readonly sending = computed(() =>
    [...this.slow().values()].some((method) => MUTATIONS.has(method)),
  );

  start(method: string): number {
    const id = ++this.next;
    this.timers.set(
      id,
      setTimeout(() => {
        this.timers.delete(id);
        this.slow.update((current) => new Map(current).set(id, method.toUpperCase()));
      }, SLOW_AFTER_MS),
    );
    return id;
  }

  stop(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    if (this.slow().has(id)) {
      this.slow.update((current) => {
        const copy = new Map(current);
        copy.delete(id);
        return copy;
      });
    }
  }
}

/** Suit chaque requête vers l'API (succès, erreur ou abandon). */
export const slowRequestsInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/')) {
    return next(req);
  }
  const requests = inject(SlowRequests);
  const id = requests.start(req.method);
  return next(req).pipe(finalize(() => requests.stop(id)));
};

/**
 * Bandeau « service lent » (amélioration : distinguer hors connexion, lenteur et panne).
 * Hors connexion : bandeau dédié (ConnectionStatus) ; panne : message de l'écran concerné.
 */
@Component({
  selector: 'app-slow-service',
  imports: [MatIconModule],
  template: `
    <div class="slot" role="status" aria-live="polite">
      @if (requests.active()) {
        <div class="banner" data-testid="slow-banner">
          <mat-icon aria-hidden="true">hourglass_top</mat-icon>
          <p>
            <strong>Le service met plus de temps que d'habitude.</strong>
            @if (requests.sending()) {
              Votre envoi est toujours en cours : ne fermez pas la page et ne cliquez pas une
              seconde fois.
            } @else {
              Le chargement continue, merci de patienter quelques secondes.
            }
          </p>
        </div>
      }
    </div>
  `,
  styles: `
    .banner {
      position: fixed;
      top: 8px;
      left: 50%;
      z-index: 1050;
      transform: translateX(-50%);
      display: flex;
      align-items: center;
      gap: 10px;
      max-width: min(640px, calc(100vw - 32px));
      padding: 10px 16px;
      border-radius: 12px;
      background: var(--mat-sys-secondary-container);
      color: var(--mat-sys-on-secondary-container);
      box-shadow: var(--mat-sys-level3);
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
export class SlowService {
  protected readonly requests = inject(SlowRequests);
}
