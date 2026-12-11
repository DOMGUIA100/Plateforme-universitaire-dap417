import { inject } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';

import { homePathFor } from '../layout/navigation';
import { SessionService } from './session.service';

/** Connexion et création de compte : un utilisateur déjà connecté est renvoyé vers son accueil. */
export const guestGuard: CanMatchFn = () => {
  const session = inject(SessionService);
  const role = session.role();
  if (session.isActive() && role) {
    return inject(Router).createUrlTree([homePathFor(role)]);
  }
  return true;
};
