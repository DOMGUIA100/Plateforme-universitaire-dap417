import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { Page } from '../../../core/api/api-models';
import { SessionService } from '../../../core/auth/session.service';
import { UserError, toUserError } from '../../../core/errors/user-error';
import {
  ACCEPT_ATTRIBUTE,
  DOCUMENT_LABELS,
  UPLOAD_CANCELLED,
  DOCUMENT_TYPES,
  DocumentType,
  DocumentUploader,
  StudentDocument,
  UPLOAD_TIPS,
  latestByType,
} from '../../../shared/domain/documents';
import {
  ENROLLMENT_TYPE_LABELS,
  Enrollment,
  EnrollmentHistory,
  isFinal,
} from '../../../shared/domain/enrollments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { keepDraftOnExpiry } from '../../../core/forms/keep-draft';
import { EnrollmentHistoryList } from '../../../shared/ui/enrollment-history/enrollment-history';
import { EnrollmentTimeline } from '../../../shared/ui/enrollment-timeline/enrollment-timeline';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { FileDrop } from '../../../shared/ui/upload-confirm/file-drop.directive';
import { UploadConfirm } from '../../../shared/ui/upload-confirm/upload-confirm';
import { shrinkImage } from '../../../shared/domain/image-shrink';
import { ErrorNextStep } from '../../../shared/ui/error-next-step/error-next-step';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';

/** Pièce qui empêche une nouvelle soumission (absente ou refusée), ou remplacée depuis et en attente de vérification. */
export interface DocumentToFix {
  type: DocumentType;
  state: 'missing' | 'refused' | 'pending';
  reason: string | null;
}

/**
 * Suivi du dossier (BF6) : demande la plus récente, étape actuelle, historique des changements d'état (RG5)
 * et demandes précédentes. Dossier INCOMPLET : chaque pièce refusée est listée avec son motif et peut être
 * remplacée ici même ; la nouvelle soumission est proposée dès que plus rien n'est absent ni refusé.
 */
@Component({
  selector: 'app-dossier-page',
  imports: [
    ErrorNextStep,
    ErrorReference,
    FileDrop,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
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
  private readonly uploader = inject(DocumentUploader);
  private readonly userId = inject(SessionService).session()?.userId;
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  protected readonly typeLabels = ENROLLMENT_TYPE_LABELS;
  protected readonly labels = DOCUMENT_LABELS;
  protected readonly accept = ACCEPT_ATTRIBUTE;
  protected readonly tips = UPLOAD_TIPS;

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

  /** Pièces de l'étudiant, chargées seulement pour un dossier INCOMPLET. */
  protected readonly documents = httpResource<StudentDocument[]>(() =>
    this.latest()?.status === 'INCOMPLET' && this.userId
      ? `/api/students/${this.userId}/documents`
      : undefined,
  );

  protected readonly toFix = computed<DocumentToFix[]>(() => {
    if (!this.documents.hasValue()) {
      return [];
    }
    const latest = latestByType(this.documents.value());
    // Une pièce déposée après l'entrée en INCOMPLET est un remplacement (updatedAt pour les anciennes réponses).
    const latestEnrollment = this.latest();
    const incompleteSince = Date.parse(
      latestEnrollment?.statusChangedAt ?? latestEnrollment?.updatedAt ?? '',
    );
    const items: DocumentToFix[] = [];
    for (const type of DOCUMENT_TYPES) {
      const document = latest.get(type);
      if (!document) {
        items.push({ type, state: 'missing', reason: null });
      } else if (document.complianceStatus === 'NON_CONFORME') {
        items.push({ type, state: 'refused', reason: document.rejectionReason ?? null });
      } else if (
        document.complianceStatus === 'EN_ATTENTE' &&
        Date.parse(document.uploadedAt) > incompleteSince
      ) {
        items.push({ type, state: 'pending', reason: null });
      }
    }
    return items;
  });

  /** Plus aucune pièce absente ni refusée : le dossier peut être soumis à nouveau. */
  protected readonly ready = computed(
    () => this.documents.hasValue() && this.toFix().every((item) => item.state === 'pending'),
  );
  protected readonly blocking = computed(
    () => this.toFix().filter((item) => item.state !== 'pending').length,
  );

  private readonly confirmUpload = inject(UploadConfirm);
  protected readonly resubmitting = signal(false);
  protected readonly uploading = signal<DocumentType | null>(null);
  protected readonly uploadProgress = this.uploader.progress;

  protected cancelUpload(): void {
    this.uploader.cancel();
  }
  protected readonly uploadErrors = signal<Partial<Record<DocumentType, string>>>({});
  protected readonly failure = signal<UserError | null>(null);

  protected onFileChosen(type: DocumentType, input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.replace(type, file);
    }
  }

  async replace(type: DocumentType, chosen: File): Promise<void> {
    if (this.uploading() !== null) {
      return;
    }
    const file = await shrinkImage(chosen);
    if (!(await this.confirmUpload.confirm(type, file))) {
      return;
    }
    this.uploadErrors.update(({ [type]: _, ...rest }) => rest);
    this.uploading.set(type);
    try {
      const problem = await this.uploader.upload(type, file);
      if (problem === UPLOAD_CANCELLED) {
        this.snackBar.open('Envoi annulé.', 'OK', { duration: 4000 });
        return;
      }
      if (problem) {
        this.uploadErrors.update((current) => ({ ...current, [type]: problem }));
        return;
      }
      this.snackBar.open(`Nouveau fichier envoyé : ${DOCUMENT_LABELS[type]}.`, 'OK', {
        duration: 5000,
      });
      this.documents.reload();
    } finally {
      this.uploading.set(null);
    }
  }

  async resubmit(enrollment: Enrollment): Promise<void> {
    if (this.resubmitting()) {
      return;
    }
    this.failure.set(null);
    this.resubmitting.set(true);
    try {
      await firstValueFrom(
        this.http.post<Enrollment>(`/api/enrollments/${enrollment.id}/resubmit`, null),
      );
      this.snackBar.open(
        "Dossier soumis à nouveau : il sera repris par l'agent des inscriptions.",
        'OK',
        {
          duration: 6000,
        },
      );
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

  /** Amélioration 20 : l'étudiant répond à un message de l'agent, tant que la demande n'est pas décidée. */
  protected readonly reply = signal('');
  /** Point 3 : réponse à l'agent commencée, gardée si la session expire. */
  protected readonly replyRestored = keepDraftOnExpiry<string>(
    'dossier-reply',
    () => (this.reply().trim() ? this.reply() : null),
    (text) => this.reply.set(text),
  );
  protected readonly replyMax = 1000;
  protected readonly replying = signal(false);
  protected readonly replyError = signal<string | null>(null);

  protected readonly canReply = computed(() => {
    const latest = this.latest();
    return (
      !!latest &&
      !isFinal(latest.status) &&
      this.history.hasValue() &&
      this.history.value().some((entry) => entry.kind === 'MESSAGE')
    );
  });

  async sendReply(): Promise<void> {
    const enrollment = this.latest();
    const text = this.reply().trim();
    if (!enrollment || !text || this.replying()) {
      return;
    }
    this.replying.set(true);
    this.replyError.set(null);
    try {
      await firstValueFrom(
        this.http.post<EnrollmentHistory>(`/api/enrollments/${enrollment.id}/replies`, {
          message: text,
        }),
      );
      this.reply.set('');
      this.snackBar.open('Réponse envoyée au service des inscriptions.', 'OK', { duration: 4000 });
      this.history.reload();
    } catch (error) {
      const failure = toUserError(error);
      this.replyError.set(failure.message);
    } finally {
      this.replying.set(false);
    }
  }
}
