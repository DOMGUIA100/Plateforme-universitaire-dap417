import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { Page } from '../../../core/api/api-models';
import { UserError, toUserError } from '../../../core/errors/user-error';
import {
  DOCUMENT_LABELS,
  DOCUMENT_TYPES,
  DocumentDownloader,
  DocumentType,
  StudentDocument,
  compliantCount,
  formatSize,
  latestByType,
} from '../../../shared/domain/documents';
import {
  ENROLLMENT_TYPE_LABELS,
  Enrollment,
  EnrollmentHistory,
  Student,
  isFinal,
  reviewerLabel,
} from '../../../shared/domain/enrollments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { EnrollmentHistoryList } from '../../../shared/ui/enrollment-history/enrollment-history';
import {
  ENROLLMENT_REJECTION_REASONS,
  documentRefusalReasons,
} from '../../../shared/domain/reasons';
import {
  DocumentPreviewData,
  DocumentPreviewDialog,
  DocumentPreviewResult,
} from '../../../shared/ui/document-preview/document-preview-dialog';
import { Confirmation } from '../../../shared/ui/confirm-dialog/confirm-dialog';
import { ReasonDialog, ReasonDialogData } from '../../../shared/ui/reason-dialog/reason-dialog';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import { HasUnsavedChanges, warnBeforeUnload } from '../../../core/forms/unsaved-changes';
import { keepDraftOnExpiry } from '../../../core/forms/keep-draft';
import {
  KeyboardShortcuts,
  Shortcut,
} from '../../../shared/ui/keyboard-shortcuts/keyboard-shortcuts';
import { SessionService } from '../../../core/auth/session.service';
import { ErrorNextStep } from '../../../shared/ui/error-next-step/error-next-step';

type Decision = 'VALIDER' | 'REJETER';

/**
 * Examen d'une demande par l'agent des inscriptions (BF4, BF7) : profil de l'étudiant, vérification de chaque pièce,
 * prise en charge, puis validation ou rejet motivé. Les règles sont celles du service : validation seulement si
 * le dossier est complet (RG2) et le paiement confirmé (RG1) ; ses refus (409, 422, 503) sont affichés tels quels.
 */
@Component({
  selector: 'app-enrollment-detail-page',
  imports: [
    ErrorNextStep,
    ErrorReference,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    AsyncState,
    AsyncData,
    EnrollmentHistoryList,
    StatusBadge,
    KeyboardShortcuts,
  ],
  templateUrl: './enrollment-detail-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './enrollment-detail-page.scss'],
})
export class EnrollmentDetailPage implements HasUnsavedChanges {
  private readonly http = inject(HttpClient);
  private readonly sessionService = inject(SessionService);

  /** Amélioration 24 : qui vérifie la demande (« vous » ou nom court). */
  protected reviewer(item: Enrollment): string {
    return reviewerLabel(item, this.sessionService.session()?.userId);
  }
  private readonly dialog = inject(MatDialog);
  private readonly confirmation = inject(Confirmation);
  private readonly snackBar = inject(MatSnackBar);
  protected readonly downloader = inject(DocumentDownloader);
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  /** Identifiant de la demande, lu dans l'adresse (/agent/inscriptions/:id). */
  readonly id = input.required<string>();

  protected readonly types = DOCUMENT_TYPES;
  protected readonly labels = DOCUMENT_LABELS;
  protected readonly typeLabels = ENROLLMENT_TYPE_LABELS;
  protected readonly size = formatSize;
  protected readonly final = isFinal;

  protected readonly enrollment = httpResource<Enrollment>(() => `/api/enrollments/${this.id()}`);
  protected readonly history = httpResource<EnrollmentHistory[]>(
    () => `/api/enrollments/${this.id()}/history`,
  );

  private readonly studentUserId = computed(() =>
    this.enrollment.hasValue() ? this.enrollment.value().studentUserId : undefined,
  );
  protected readonly student = httpResource<Student>(() => {
    const userId = this.studentUserId();
    return userId ? `/api/students/${userId}` : undefined;
  });
  protected readonly documents = httpResource<StudentDocument[]>(() => {
    const userId = this.studentUserId();
    return userId ? `/api/students/${userId}/documents` : undefined;
  });

  /** Plus rien à faire ici (décision rendue, ou dossier rendu à l'étudiant) : on propose la suivante. */
  protected readonly doneHere = computed(() => {
    if (!this.enrollment.hasValue()) {
      return false;
    }
    const status = this.enrollment.value().status;
    return isFinal(status) || status === 'INCOMPLET';
  });

  /** File des demandes à prendre en charge (chargée seulement quand l'agent en a fini avec celle-ci). */
  protected readonly queue = httpResource<Page<Enrollment>>(() =>
    this.doneHere()
      ? { url: '/api/enrollments', params: { status: 'SOUMIS', page: 0, size: 2 } }
      : undefined,
  );
  protected readonly nextId = computed(() =>
    this.queue.hasValue()
      ? (this.queue.value().content.find((item) => item.id !== this.id())?.id ?? null)
      : null,
  );
  protected readonly waiting = computed(() =>
    this.queue.hasValue() ? this.queue.value().page.totalElements : 0,
  );

  protected readonly latest = computed(() =>
    this.documents.hasValue()
      ? latestByType(this.documents.value())
      : new Map<DocumentType, StudentDocument>(),
  );
  protected readonly compliant = computed(() =>
    this.documents.hasValue() ? compliantCount(this.documents.value()) : 0,
  );
  /** Les 4 cartes de pièces restent affichées même sans aucune pièce déposée. */
  protected readonly neverEmpty = () => false;

  /** Action en cours (prise en charge, décision ou vérification d'une pièce). */
  protected readonly busy = signal<string | null>(null);
  protected readonly failure = signal<UserError | null>(null);

  /** Amélioration 34 : raccourcis clavier de la fiche (boutons visés par leur data-testid). */
  protected readonly shortcuts: readonly Shortcut[] = [
    { key: 'p', label: 'Prendre en charge', target: 'take' },
    {
      key: 'v',
      label: "Valider l'inscription (avec confirmation)",
      target: 'validate',
    },
    { key: 'r', label: 'Rejeter la demande (motif demandé)', target: 'reject' },
    { key: 's', label: 'Ouvrir la demande suivante', target: 'next-enrollment' },
    { key: 'm', label: "Écrire à l'étudiant", target: 'message-text' },
  ];

  /** Amélioration 19 : message libre à l'étudiant, tracé dans l'historique et notifié. */
  protected readonly message = signal('');
  protected readonly messageMax = 1000;

  /** Amélioration 32 : message à l'étudiant commencé mais pas envoyé. */
  private readonly unloadWarning = warnBeforeUnload(() => this.hasUnsavedChanges());

  hasUnsavedChanges(): boolean {
    return this.message().trim().length > 0;
  }

  /** Point 3 : message commencé, gardé si la session expire, rendu sur la même demande. */
  protected readonly messageRestored = keepDraftOnExpiry<{ id: string; text: string }>(
    'enrollment-message',
    () => (this.hasUnsavedChanges() ? { id: this.id(), text: this.message() } : null),
    (draft) => {
      if (draft.id !== this.id()) return false;
      this.message.set(draft.text);
      return true;
    },
  );

  async sendMessage(): Promise<void> {
    const text = this.message().trim();
    if (!text) {
      return;
    }
    await this.run('message', async () => {
      await firstValueFrom(
        this.http.post<EnrollmentHistory>(`/api/enrollments/${this.id()}/messages`, {
          message: text,
        }),
      );
      this.message.set('');
      this.snackBar.open("Message envoyé à l'étudiant.", 'OK', { duration: 4000 });
    });
  }

  async take(): Promise<void> {
    await this.run('take', async () => {
      const updated = await firstValueFrom(
        this.http.patch<Enrollment>(`/api/enrollments/${this.id()}/take`, null),
      );
      this.enrollment.set(updated);
      this.snackBar.open('Demande prise en charge.', 'OK', { duration: 4000 });
    });
  }

  async decide(decision: Decision): Promise<void> {
    let reason: string | undefined;
    if (decision === 'REJETER') {
      reason = await this.askReason({
        title: 'Rejeter la demande',
        message:
          "Le motif est envoyé à l'étudiant (notification et e-mail) et conservé dans l'historique. Le rejet est définitif : l'étudiant devra faire une nouvelle demande.",
        confirmLabel: 'Rejeter la demande',
        presets: ENROLLMENT_REJECTION_REASONS,
      });
      if (!reason) {
        return;
      }
    } else if (!(await this.confirmValidation())) {
      return;
    }
    await this.run(decision, async () => {
      const updated = await firstValueFrom(
        this.http.patch<Enrollment>(
          `/api/enrollments/${this.id()}/decide`,
          reason ? { decision, reason } : { decision },
        ),
      );
      this.enrollment.set(updated);
      this.snackBar.open(
        decision === 'VALIDER' ? 'Inscription validée.' : 'Demande rejetée.',
        'OK',
        { duration: 5000 },
      );
    });
  }

  async review(document: StudentDocument, status: 'CONFORME' | 'NON_CONFORME'): Promise<void> {
    let reason: string | undefined;
    if (status === 'NON_CONFORME') {
      reason = await this.askReason({
        title: `Refuser : ${DOCUMENT_LABELS[document.docType]}`,
        message:
          "Indiquez ce qui ne va pas : l'étudiant le verra et pourra déposer une nouvelle version.",
        confirmLabel: 'Refuser la pièce',
        presets: documentRefusalReasons(document.docType),
      });
      if (!reason) {
        return;
      }
    }
    await this.run(document.id, async () => {
      await firstValueFrom(
        this.http.patch<StudentDocument>(
          `/api/students/documents/${document.id}/review`,
          reason ? { status, reason } : { status },
        ),
      );
      this.documents.reload();
      // Une pièce refusée rend le dossier INCOMPLET ; acceptée à nouveau, il redevient SOUMIS : on relit l'état.
      this.enrollment.reload();
    });
  }

  /** Aperçu de la pièce ; l'agent peut la marquer directement depuis l'aperçu. */
  protected async preview(document: StudentDocument, canReview: boolean): Promise<void> {
    const ref = this.dialog.open<DocumentPreviewDialog, DocumentPreviewData, DocumentPreviewResult>(
      DocumentPreviewDialog,
      {
        data: { document, label: DOCUMENT_LABELS[document.docType], canReview },
        width: '900px',
        maxWidth: '95vw',
      },
    );
    const result = await firstValueFrom(ref.afterClosed());
    if (result) {
      await this.review(document, result);
    }
  }

  protected async download(document: StudentDocument): Promise<void> {
    try {
      await this.downloader.download(document);
    } catch (error) {
      const failure = toUserError(error);
      this.snackBar.open(`${failure.title} : ${failure.message}`, 'Fermer', { duration: 8000 });
    }
  }

  private confirmValidation(): Promise<boolean> {
    const student = this.student.hasValue() ? this.student.value() : undefined;
    const who = student ? `${student.firstName} ${student.lastName}` : "l'étudiant";
    return this.confirmation.ask({
      title: "Valider l'inscription",
      message: `L'inscription de ${who} devient définitive : son attestation d'inscription sera disponible dans son espace.`,
      notified: "L'étudiant reçoit une notification et un e-mail.",
      definitive: true,
      confirmLabel: "Valider l'inscription",
    });
  }

  private async askReason(data: ReasonDialogData): Promise<string | undefined> {
    const ref = this.dialog.open<ReasonDialog, ReasonDialogData, string>(ReasonDialog, {
      data,
      width: '520px',
      maxWidth: '95vw',
    });
    return firstValueFrom(ref.afterClosed());
  }

  /** Exécute une action ; en cas de refus, affiche le message et recharge l'état réel de la demande. */
  private async run(key: string, action: () => Promise<void>): Promise<void> {
    if (this.busy()) {
      return;
    }
    this.failure.set(null);
    this.busy.set(key);
    try {
      await action();
    } catch (error) {
      this.failure.set(toUserError(error));
      // Une validation refusée peut avoir fait passer le dossier à INCOMPLET (RG2) : on relit l'état.
      this.enrollment.reload();
      setTimeout(() => this.alertBox()?.nativeElement.focus());
    } finally {
      this.busy.set(null);
      this.history.reload();
    }
  }
}
