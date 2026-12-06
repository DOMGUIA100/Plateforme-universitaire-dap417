import { HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';

import { SessionService } from './session.service';

/** Ajoute le jeton aux appels de l'API (`/api/**`) uniquement, jamais vers un autre domaine. */
export const authInterceptor: HttpInterceptorFn = (request, next) => {
  const session = inject(SessionService).session();
  if (!session || !request.url.startsWith('/api/')) {
    return next(request);
  }
  return next(
    request.clone({ setHeaders: { Authorization: `Bearer ${session.accessToken}` } }),
  );
};
