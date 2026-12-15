import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { Page } from '../../../core/api/api-models';
import { toUserError } from '../../../core/errors/user-error';
import { FrenchPaginatorIntl } from '../../../core/i18n/french-paginator-intl';
import {
  Notification,
  eventStyle,
  relativeTime,
} from '../../../core/notifications/notification-events';
import { UnreadCountService } from '../../../core/notifications/unread-count.service';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';

export const NOTIFICATIONS_PAGE_SIZE = 20;

/** Point 12 : délai pendant lequel « Tout marquer comme lu » peut être annulé, avant tout envoi. */
export const MARK_ALL_UNDO_MS = 6000;

type Filter = 'all' | 'unread';

/**
 * Notifications de l'étudiant (cahier §11.1) : plus récentes en premier,
 * filtre « Non lues », lien vers la page concernée, marquage comme lue.
 */
@Component({
  selector: 'app-notifications-page',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatPaginatorModule,
    AsyncState,
    AsyncData,
  ],
  providers: [{ provide: MatPaginatorIntl, useClass: FrenchPaginatorIntl }],
  templateUrl: './notifications-page.html',
  styleUrl: './notifications-page.scss',
})
export class NotificationsPage {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly unread = inject(UnreadCountService);

  protected readonly filter = signal<Filter>('all');
  protected readonly pageIndex = signal(0);
  /** Notifications en cours de marquage : leur bouton est désactivé. */
  protected readonly pending = signal<ReadonlySet<string>>(new Set());
  protected readonly unreadCount = this.unread.count;
  protected readonly pageSize = NOTIFICATIONS_PAGE_SIZE;

  protected readonly notifications = httpResource<Page<Notification>>(() => ({
    url: '/api/notifications/my',
    params: {
      unreadOnly: this.filter() === 'unread',
      page: this.pageIndex(),
      size: NOTIFICATIONS_PAGE_SIZE,
    },
  }));

  protected readonly emptyTitle = computed(() =>
    this.filter() === 'unread' ? 'Aucune notification non lue' : 'Aucune notification',
  );

  protected readonly style = eventStyle;
  protected readonly ago = (iso: string) => relativeTime(iso);

  protected setFilter(value: Filter): void {
    this.pageIndex.set(0);
    this.filter.set(value);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
  }

  protected readonly markingAll = signal(false);

  /**
   * Amélioration 28 + point 12 : marque toutes les notifications non lues en un clic. La liste paraît
   * lue tout de suite, mais rien n'est envoyé pendant quelques secondes : « Annuler » remet tout en
   * l'état. Quitter la page pendant ce délai n'empêche pas l'envoi.
   */
  async markAllRead(): Promise<void> {
    const count = this.unreadCount();
    if (this.markingAll() || count === 0) {
      return;
    }
    this.markingAll.set(true);
    const undo = this.snackBar.open(
      count === 1
        ? '1 notification marquée comme lue.'
        : `${count} notifications marquées comme lues.`,
      'Annuler',
      { duration: MARK_ALL_UNDO_MS },
    );
    const { dismissedByAction } = await firstValueFrom(undo.afterDismissed());
    if (dismissedByAction) {
      this.markingAll.set(false);
      this.snackBar.open('Annulé : vos notifications restent non lues.', 'OK', { duration: 4000 });
      return;
    }
    try {
      await firstValueFrom(
        this.http.patch<{ count: number }>('/api/notifications/my/read-all', null),
      );
      this.notifications.reload();
      this.unread.refresh();
    } catch (error) {
      const userError = toUserError(error);
      this.snackBar.open(
        `Les notifications n'ont pas été marquées comme lues. ${userError.title} : ${userError.message}`,
        'Fermer',
        { duration: 8000 },
      );
    } finally {
      this.markingAll.set(false);
    }
  }

  /** Lue à l'écran : vraiment lue, ou comprise dans un « Tout marquer comme lu » en attente. */
  protected shownRead(notification: Notification): boolean {
    return notification.read || this.markingAll();
  }

  /** Marque comme lue ; sans effet si elle l'est déjà ou si l'appel est en cours. */
  async markRead(notification: Notification): Promise<void> {
    if (notification.read || this.pending().has(notification.id)) {
      return;
    }
    this.pending.update((ids) => new Set(ids).add(notification.id));
    try {
      const updated = await firstValueFrom(
        this.http.patch<Notification>(`/api/notifications/${notification.id}/read`, null),
      );
      this.notifications.update((page) =>
        page
          ? {
              ...page,
              content: page.content.map((item) =>
                item.id === notification.id ? { ...item, ...updated, read: true } : item,
              ),
            }
          : page,
      );
      this.unread.refresh();
    } catch (error) {
      const userError = toUserError(error);
      this.snackBar.open(`${userError.title} : ${userError.message}`, 'Fermer', {
        duration: 6000,
      });
    } finally {
      this.pending.update((ids) => {
        const next = new Set(ids);
        next.delete(notification.id);
        return next;
      });
    }
  }
}
