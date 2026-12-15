import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { tap } from 'rxjs';

const MUTATIONS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Compteur des modifications réussies envoyées à l'API (dépôt, demande, paiement…). Les vues de
 * synthèse (barre de parcours) s'y abonnent pour se relire sans attendre un changement de page.
 */
@Injectable({ providedIn: 'root' })
export class ApiMutations {
  private readonly count = signal(0);
  readonly version = this.count.asReadonly();

  changed(): void {
    this.count.update((value) => value + 1);
  }
}

export const apiMutationsInterceptor: HttpInterceptorFn = (req, next) => {
  if (!req.url.startsWith('/api/') || !MUTATIONS.has(req.method.toUpperCase())) {
    return next(req);
  }
  const mutations = inject(ApiMutations);
  return next(req).pipe(
    tap((event) => {
      if (event instanceof HttpResponse && event.ok) {
        mutations.changed();
      }
    }),
  );
};
