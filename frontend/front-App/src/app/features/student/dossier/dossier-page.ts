import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { Page } from '../../../core/api/api-models';
import { UserError, toUserError } from '../../../core/errors/user-error';
import {
  ENROLLMENT_TYPE_LABELS,
  Enrollment,
  EnrollmentHistory,
} from '../../../shared/domain/enrollments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { EnrollmentHistoryList } from '../../../shared/ui/enrollment-history/enrollment-history';
import { EnrollmentTimeline } from '../../../shared/ui/enrollment-timeline/enrollment-timeline';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';

/**
 * Suivi du dossier (BF6) : demande la plus récente, étape actuelle, historique des changements d'état (RG5)
 * et demandes précédentes. Un dossier INCOMPLET peut être soumis à nouveau une fois les pièces conformes.
 */
@Component({
  selector: 'app-dossier-page',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    AsyncState,
    AsyncData,
    EnrollmentHistoryList,
    EnrollmentTimeline,
    StatusBadge,
  ],
  templateUrl: './dossier-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './dossier-page.scss'],
})
export class DossierPage {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  protected readonly typeLabels = ENROLLMENT_TYPE_LABELS;

  protected readonly enrollments = httpResource<Page<Enrollment>>(() => ({
    url: '/api/enrollments/my',
    params: { page: 0, size: 20 },
  }));

  /** Demande la plus récente (le service trie par date décroissante). */
  protected readonly latest = computed(() =>
    this.enrollments.hasValue() ? (this.enrollments.value().content[0] ?? null) : null,
  );
  protected readonly previous = computed(() =>
    this.enrollments.hasValue() ? this.enrollments.value().content.slice(1) : [],
  );

  protected readonly history = httpResource<EnrollmentHistory[]>(() => {
    const latest = this.latest();
    return latest ? `/api/enrollments/${latest.id}/history` : undefined;
  });

  protected readonly resubmitting = signal(false);
  protected readonly failure = signal<UserError | null>(null);

  async resubmit(enrollment: Enrollment): Promise<void> {
    if (this.resubmitting()) {
      return;
    }
    this.failure.set(null);
    this.resubmitting.set(true);
    try {
      await firstValueFrom(this.http.post<Enrollment>(`/api/enrollments/${enrollment.id}/resubmit`, null));
      this.snackBar.open("Dossier soumis à nouveau : il sera repris par l'agent des inscriptions.", 'OK', {
        duration: 6000,
      });
      this.enrollments.reload();
      // Même demande, donc même adresse : l'historique ne se recharge pas de lui-même.
      this.history.reload();
    } catch (error) {
      this.failure.set(toUserError(error));
      setTimeout(() => this.alertBox()?.nativeElement.focus());
    } finally {
      this.resubmitting.set(false);
    }
  }
}
