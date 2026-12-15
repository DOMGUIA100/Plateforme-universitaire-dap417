import { CurrencyPipe, DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatRadioModule } from '@angular/material/radio';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { Page } from '../../../core/api/api-models';
import { SessionService } from '../../../core/auth/session.service';
import { UserError, toUserError } from '../../../core/errors/user-error';
import {
  ENROLLMENT_TYPE_LABELS,
  Enrollment,
  EnrollmentType,
  Formation,
} from '../../../shared/domain/enrollments';
import {
  DOCUMENT_LABELS,
  DOCUMENT_TYPES,
  StudentDocument,
  latestByType,
} from '../../../shared/domain/documents';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import { CLOSING_SOON_DAYS, closingLabel, daysUntil } from '../../../shared/domain/enrollments';
import { ErrorNextStep } from '../../../shared/ui/error-next-step/error-next-step';

/**
 * Demande d'inscription ou de réinscription (BF5). Une seule demande active par étudiant et par année (RG6) :
 * si une demande est en cours ou validée, l'écran renvoie vers son suivi au lieu du formulaire.
 * Le service vérifie le dossier auprès d'Étudiants : pièces complètes → SOUMIS, sinon INCOMPLET.
 */
@Component({
  selector: 'app-enrollment-page',
  imports: [
    ErrorNextStep,
    ErrorReference,
    CurrencyPipe,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatRadioModule,
    AsyncState,
    AsyncData,
    StatusBadge,
  ],
  templateUrl: './enrollment-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './enrollment-page.scss'],
})
export class EnrollmentPage {
  /** Amélioration 22 : date limite de chaque formation, mise en avant dans les derniers jours. */
  protected readonly daysLeft = (day: string) => daysUntil(day);
  protected readonly closing = closingLabel;
  protected readonly closingSoon = CLOSING_SOON_DAYS;

  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  protected readonly typeLabels = ENROLLMENT_TYPE_LABELS;
  protected readonly types: EnrollmentType[] = ['INSCRIPTION', 'REINSCRIPTION'];

  protected readonly formations = httpResource<Formation[]>(() => '/api/formations');
  protected readonly mine = httpResource<Page<Enrollment>>(() => ({
    url: '/api/enrollments/my',
    params: { page: 0, size: 1 },
  }));

  /** Demande en cours ou validée : une nouvelle demande serait refusée (RG6). */
  protected readonly active = computed(() => {
    const latest = this.mine.hasValue() ? this.mine.value().content[0] : undefined;
    return latest && latest.status !== 'REJETE' ? latest : null;
  });

  protected readonly formationId = signal<string | null>(null);
  protected readonly type = signal<EnrollmentType>('INSCRIPTION');
  protected readonly submitting = signal(false);
  protected readonly failure = signal<UserError | null>(null);
  protected readonly chooseFirst = signal(false);

  private readonly userId = inject(SessionService).session()?.userId;

  /** Pièces de l'étudiant, chargées dès qu'une formation est choisie (récapitulatif avant envoi). */
  protected readonly documents = httpResource<StudentDocument[]>(() =>
    this.userId && this.formationId() ? `/api/students/${this.userId}/documents` : undefined,
  );

  /** Pièces absentes ou refusées : la demande serait enregistrée « Incomplet ». */
  protected readonly notReady = computed(() => {
    if (!this.documents.hasValue()) {
      return null;
    }
    const latest = latestByType(this.documents.value());
    return DOCUMENT_TYPES.filter((type) => {
      const document = latest.get(type);
      return !document || document.complianceStatus === 'NON_CONFORME';
    }).map((type) => DOCUMENT_LABELS[type]);
  });

  protected readonly selected = computed(() => {
    const id = this.formationId();
    return this.formations.hasValue()
      ? (this.formations.value().find((f) => f.id === id) ?? null)
      : null;
  });

  protected select(id: string): void {
    this.formationId.set(id);
    this.chooseFirst.set(false);
  }

  submit(): void {
    if (this.submitting()) {
      return;
    }
    this.failure.set(null);
    const formation = this.selected();
    if (!formation) {
      this.chooseFirst.set(true);
      return;
    }
    this.submitting.set(true);
    this.http
      .post<Enrollment>('/api/enrollments', {
        formationId: formation.id,
        academicYear: formation.academicYear,
        type: this.type(),
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (enrollment) => {
          const text =
            enrollment.status === 'INCOMPLET'
              ? 'Demande enregistrée, mais votre dossier est incomplet : complétez vos pièces.'
              : "Demande envoyée : elle sera examinée par l'agent des inscriptions.";
          this.snackBar.open(text, 'OK', { duration: 7000 });
          void this.router.navigateByUrl('/etudiant/dossier');
        },
        error: (error: unknown) => {
          this.failure.set(toUserError(error));
          setTimeout(() => this.alertBox()?.nativeElement.focus());
        },
      });
  }
}
