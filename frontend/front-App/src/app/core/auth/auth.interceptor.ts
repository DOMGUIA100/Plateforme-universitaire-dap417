import { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError, timeout } from 'rxjs';

import { FormDrafts } from '../forms/drafts';
import { SessionService } from './session.service';

/** Au-delà, l'appel est abandonné et l'écran propose « Réessayer » (la Gateway coupe avant : 504). */
export const REQUEST_TIMEOUT_MS = 30_000;

/** Appels publics : un 401 y signifie « identifiants incorrects », pas « session expirée ». */
const PUBLIC_AUTH_PATHS = ['/api/auth/login', '/api/auth/register'];

/**
 * Pour chaque appel de l'API (`/api/**`) uniquement, jamais vers un autre domaine :
 * - ajoute le jeton et un identifiant de corrélation (N3 : retrouver la requête dans les journaux) ;
 * - limite la durée d'attente ;
 * - sur 401, termine la session et renvoie vers la connexion en mémorisant la page demandée.
 */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) {
    return next(request);
  }
  const sessionService = inject(SessionService);
  const router = inject(Router);
  const drafts = inject(FormDrafts);
  const session = sessionService.session();

  const headers: Record<string, string> = { 'X-Correlation-Id': crypto.randomUUID() };
  if (session) {
    headers['Authorization'] = `Bearer ${session.accessToken}`;
  }

  return next(request.clone({ setHeaders: headers })).pipe(
    timeout(REQUEST_TIMEOUT_MS),
    catchError((error: unknown) => {
      const isPublic = PUBLIC_AUTH_PATHS.some((path) => request.url.startsWith(path));
      if (error instanceof HttpErrorResponse && error.status === 401 && !isPublic && session) {
        // Point 3 : la saisie en cours est gardée, puis rendue après reconnexion.
        drafts.saveAllForExpiry();
        sessionService.end();
        const returnUrl = router.url;
        void router
          .navigate(['/connexion'], {
            queryParams: { expiree: 1, retour: returnUrl !== '/' ? returnUrl : null },
          })
          .then(
            () => drafts.expiryHandled(),
            () => drafts.expiryHandled(),
          );
      }
      return throwError(() => error);
    }),
  );
};
