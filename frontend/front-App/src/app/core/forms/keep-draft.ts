import { DestroyRef, inject, signal } from '@angular/core';
import { MatSnackBar } from '@angular/material/snack-bar';

import { SessionService } from '../auth/session.service';
import { FormDrafts } from './drafts';

/**
 * À appeler dans le constructeur d'une page : `read` donne la saisie à garder (ou `null` s'il n'y
 * a rien), `restore` la remet en place. Renvoie un signal vrai quand une saisie a été restaurée.
 * La clé est propre au compte : un autre compte, sur le même onglet, ne voit pas ce brouillon.
 */
export function keepDraftOnExpiry<T>(
  name: string,
  read: () => T | null,
  /** Renvoie `false` si le brouillon ne correspond pas à la page (autre demande, par exemple). */
  restore: (value: T) => boolean | void,
) {
  const drafts = inject(FormDrafts);
  const userId = inject(SessionService).session()?.userId ?? 'anonyme';
  const key = `${userId}.${name}`;
  const restored = signal(false);
  const snackBar = inject(MatSnackBar);
  const saved = drafts.take<T>(key);
  if (saved !== null) {
    // Après la création des champs du composant : restauré au prochain tour.
    queueMicrotask(() => {
      if (restore(saved) === false) return;
      restored.set(true);
      snackBar.open(
        'Votre saisie a été conservée pendant la reconnexion : vérifiez-la, puis envoyez-la.',
        'OK',
        { duration: 8000 },
      );
    });
  }
  const unregister = drafts.register(() => {
    const value = read();
    if (value !== null) drafts.store(key, value);
  });
  inject(DestroyRef).onDestroy(unregister);
  return restored.asReadonly();
}
