import { CurrencyPipe, DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { Page } from '../../../core/api/api-models';
import { SessionService } from '../../../core/auth/session.service';
import {
  Notification,
  eventStyle,
  relativeTime,
} from '../../../core/notifications/notification-events';
import { UnreadCountService } from '../../../core/notifications/unread-count.service';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { EnrollmentTimeline } from '../../../shared/ui/enrollment-timeline/enrollment-timeline';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { Enrollment, Payment, nextAction } from './next-action';

/**
 * Tableau de bord étudiant (cahier §11.3) : demande en cours, paiements, notifications.
 * Chaque carte charge ses données séparément : si un service est arrêté,
 * seule sa carte affiche l'erreur, les autres restent utilisables (exigence N6).
 */
@Component({
  selector: 'app-student-dashboard',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    AsyncState,
    AsyncData,
    EnrollmentTimeline,
    StatusBadge,
  ],
  templateUrl: './student-dashboard.html',
  styleUrl: './student-dashboard.scss',
})
export class StudentDashboard {
  private readonly session = inject(SessionService);

  protected readonly firstName = computed(
    () => this.session.displayName().split(' ')[0] ?? '',
  );
  protected readonly unreadCount = inject(UnreadCountService).count;

  /** Demande la plus récente (le service trie par date décroissante). */
  protected readonly enrollments = httpResource<Page<Enrollment>>(() => ({
    url: '/api/enrollments/my',
    params: { page: 0, size: 1 },
  }));

  protected readonly payments = httpResource<Page<Payment>>(() => ({
    url: '/api/payments/my',
    params: { page: 0, size: 3 },
  }));

  protected readonly notifications = httpResource<Page<Notification>>(() => ({
    url: '/api/notifications/my',
    params: { unreadOnly: true, page: 0, size: 3 },
  }));

  protected readonly action = computed(() => {
    // On attend aussi les paiements (ou leur échec) pour ne pas afficher une action puis une autre.
    const paymentsSettled = this.payments.hasValue() || this.payments.status() === 'error';
    if (!this.enrollments.hasValue() || !paymentsSettled) {
      return null;
    }
    const latest = this.enrollments.value()?.content[0] ?? null;
    const payments = this.payments.hasValue() ? (this.payments.value()?.content ?? []) : null;
    return nextAction(latest, payments);
  });

  protected readonly style = eventStyle;
  protected readonly ago = (iso: string) => relativeTime(iso);
}
