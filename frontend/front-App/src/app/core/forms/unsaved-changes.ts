import { DOCUMENT } from '@angular/common';
import { DestroyRef, inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

import { FormDrafts } from './drafts';

/** Page dont la saisie peut être perdue en la quittant (amélioration 32). */
export interface HasUnsavedChanges {
  hasUnsavedChanges(): boolean;
}

export const LEAVE_MESSAGE =
  'Vos modifications ne sont pas enregistrées. Quitter cette page quand même ?';

/** Navigation dans l'application : demande confirmation si la page a une saisie non enregistrée. */
export const unsavedChangesGuard: CanDeactivateFn<HasUnsavedChanges> = (component) => {
  // Sortie forcée par l'expiration de la session : la saisie est gardée (point 3), pas de question.
  if (!component?.hasUnsavedChanges() || inject(FormDrafts).leavingForExpiry()) {
    return true;
  }
  return inject(DOCUMENT).defaultView?.confirm(LEAVE_MESSAGE) ?? true;
};

/**
 * Fermeture de l'onglet ou rechargement : le navigateur affiche sa propre confirmation.
 * À appeler dans le constructeur du composant.
 */
export function warnBeforeUnload(hasUnsavedChanges: () => boolean): void {
  const win = inject(DOCUMENT).defaultView;
  if (!win) {
    return;
  }
  const listener = (event: BeforeUnloadEvent) => {
    if (hasUnsavedChanges()) {
      event.preventDefault();
      event.returnValue = '';
    }
  };
  win.addEventListener('beforeunload', listener);
  inject(DestroyRef).onDestroy(() => win.removeEventListener('beforeunload', listener));
}
