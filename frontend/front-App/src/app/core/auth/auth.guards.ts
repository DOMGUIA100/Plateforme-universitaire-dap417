import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { Role } from './role';
import { SessionService } from './session.service';

/** Exige une session active ; sinon renvoie vers la page de connexion. */
export const authenticatedGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  if (session.isActive()) {
    return true;
  }
  session.end();
  return inject(Router).createUrlTree(['/connexion']);
};

/**
 * Exige l'un des rôles donnés. `canMatch` évite même de télécharger le code
 * de l'espace concerné. Ce contrôle sert l'ergonomie : la vraie protection
 * reste dans chaque service (403, contrôle d'appartenance — cahier §9).
 */
export function roleGuard(...roles: Role[]): CanMatchFn {
  return () => {
    const session = inject(SessionService);
    const router = inject(Router);
    if (!session.isActive()) {
      return router.createUrlTree(['/connexion']);
    }
    return session.hasRole(...roles) ? true : router.createUrlTree(['/acces-refuse']);
  };
}
