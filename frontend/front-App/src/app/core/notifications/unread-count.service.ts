import { httpResource } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import { SessionService } from '../auth/session.service';

export const UNREAD_COUNT_URL = '/api/notifications/my/unread-count';

/**
 * Nombre de notifications non lues de l'étudiant connecté, partagé par le badge
 * du shell, le tableau de bord et la page Notifications.
 * Aucune requête pour les autres rôles.
 */
@Injectable({ providedIn: 'root' })
export class UnreadCountService {
  private readonly session = inject(SessionService);

  private readonly resource = httpResource<{ count: number }>(() =>
    this.session.role() === 'STUDENT' ? UNREAD_COUNT_URL : undefined,
  );

  /** 0 tant que le compteur est inconnu ou en erreur : le badge disparaît, rien ne casse. */
  readonly count = computed(() =>
    this.resource.hasValue() ? (this.resource.value()?.count ?? 0) : 0,
  );

  refresh(): void {
    this.resource.reload();
  }
}
