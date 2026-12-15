import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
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
import type { StudentDocument } from '../../../shared/domain/documents';
import { Enrollment, Payment, nextAction } from './next-action';
import { progressSteps } from './progress';
import {
  CLOSING_SOON_DAYS,
  Formation,
  closingLabel,
  deadlineNotice,
} from '../../../shared/domain/enrollments';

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

  protected readonly firstName = computed(() => this.session.displayName().split(' ')[0] ?? '');
  protected readonly unreadCount = inject(UnreadCountService).count;

  /** Amélioration 35 : carte « Bienvenue » au premier passage, jusqu'à ce que l'étudiant la ferme. */
  private readonly welcomeKey = `dap417.welcome-dismissed.${this.session.session()?.userId ?? 'anonyme'}`;
  protected readonly showWelcome = signal(!readFlag(this.welcomeKey));

  protected dismissWelcome(): void {
    writeFlag(this.welcomeKey);
    this.showWelcome.set(false);
  }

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

  /** Profil (404 : pas encore créé) et pièces, pour la liste « Vos étapes ». */
  protected readonly profile = httpResource<unknown>(() => '/api/students/me');
  private readonly userId = this.session.session()?.userId;
  protected readonly documents = httpResource<StudentDocument[]>(() =>
    this.userId ? `/api/students/${this.userId}/documents` : undefined,
  );

  protected readonly steps = computed(() => {
    const profileError = this.profile.error();
    const noProfile = profileError instanceof HttpErrorResponse && profileError.status === 404;
    const hasProfile = this.profile.hasValue() ? true : noProfile ? false : null;
    const documents = this.documents.hasValue()
      ? this.documents.value()
      : noProfile || this.documents.error()
        ? []
        : null;
    const enrollment = this.enrollments.hasValue()
      ? (this.enrollments.value()?.content[0] ?? null)
      : this.enrollments.error()
        ? null
        : undefined;
    const payments = this.payments.hasValue() ? (this.payments.value()?.content ?? []) : null;
    const steps = progressSteps({ hasProfile, documents, enrollment, payments });
    // Parcours terminé : la liste disparaît, la carte de la demande suffit.
    return steps && steps.some((step) => step.state !== 'done') ? steps : null;
  });
  protected readonly doneCount = computed(
    () => this.steps()?.filter((step) => step.state === 'done').length ?? 0,
  );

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

  /** Amélioration 22 : formations ouvertes, pour la carte « Clôture des inscriptions ». */
  protected readonly formations = httpResource<Formation[]>(() => '/api/formations');
  protected readonly closingSoon = CLOSING_SOON_DAYS;
  protected readonly closing = closingLabel;
  protected readonly deadline = computed(() => {
    if (!this.formations.hasValue() || !this.enrollments.hasValue()) {
      return null;
    }
    return deadlineNotice(this.formations.value(), this.enrollments.value()?.content[0] ?? null);
  });

  protected readonly style = eventStyle;
  protected readonly ago = (iso: string) => relativeTime(iso);
}

/** Préférence locale : le stockage peut être indisponible (navigation privée), on n'en dépend jamais. */
function readFlag(key: string): boolean {
  try {
    return localStorage.getItem(key) === '1';
  } catch {
    return false;
  }
}

function writeFlag(key: string): void {
  try {
    localStorage.setItem(key, '1');
  } catch {
    // Sans stockage, la carte réapparaîtra à la prochaine visite : sans gravité.
  }
}
