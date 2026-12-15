import { DatePipe } from '@angular/common';
import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';

import { SessionService } from '../../../core/auth/session.service';
import { toUserError } from '../../../core/errors/user-error';
import {
  ACCEPT_ATTRIBUTE,
  DOCUMENT_LABELS,
  UPLOAD_CANCELLED,
  DOCUMENT_TYPES,
  DocumentDownloader,
  DocumentUploader,
  DocumentType,
  StudentDocument,
  compliantCount,
  formatSize,
  latestByType,
} from '../../../shared/domain/documents';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { FileDrop } from '../../../shared/ui/upload-confirm/file-drop.directive';
import { UploadConfirm } from '../../../shared/ui/upload-confirm/upload-confirm';
import { shrinkImage } from '../../../shared/domain/image-shrink';

/**
 * Pièces justificatives (BF3) : une carte par pièce exigée, avec son état de vérification.
 * Déposer à nouveau une pièce la remplace (seule la plus récente compte). Les règles de fichier
 * du service (PDF, JPEG, PNG, 5 Mo) sont vérifiées avant l'envoi ; ses refus s'affichent quand même.
 */
@Component({
  selector: 'app-documents-page',
  imports: [
    FileDrop,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    AsyncState,
    AsyncData,
    EmptyState,
    StatusBadge,
  ],
  templateUrl: './documents-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './documents-page.scss'],
})
export class DocumentsPage {
  private readonly snackBar = inject(MatSnackBar);
  protected readonly downloader = inject(DocumentDownloader);
  private readonly uploader = inject(DocumentUploader);
  private readonly userId = inject(SessionService).session()?.userId;

  protected readonly types = DOCUMENT_TYPES;
  protected readonly labels = DOCUMENT_LABELS;
  protected readonly accept = ACCEPT_ATTRIBUTE;
  protected readonly size = formatSize;

  private readonly confirmUpload = inject(UploadConfirm);

  protected readonly documents = httpResource<StudentDocument[]>(() =>
    this.userId ? `/api/students/${this.userId}/documents` : undefined,
  );

  /** 404 : pas encore de profil étudiant. */
  protected readonly noProfile = computed(() => {
    const error = this.documents.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  protected readonly latest = computed(() =>
    this.documents.hasValue()
      ? latestByType(this.documents.value())
      : new Map<DocumentType, StudentDocument>(),
  );
  protected readonly compliant = computed(() =>
    this.documents.hasValue() ? compliantCount(this.documents.value()) : 0,
  );

  /** Pièce en cours d'envoi, et message d'erreur par pièce. */
  protected readonly uploading = signal<DocumentType | null>(null);
  protected readonly uploadProgress = this.uploader.progress;

  protected cancelUpload(): void {
    this.uploader.cancel();
  }
  protected readonly errors = signal<Partial<Record<DocumentType, string>>>({});

  /** La page s'affiche même sans aucune pièce : les 4 cartes invitent au dépôt. */
  protected readonly neverEmpty = () => false;

  protected onFileChosen(type: DocumentType, input: HTMLInputElement): void {
    const file = input.files?.[0];
    input.value = '';
    if (file) {
      void this.upload(type, file);
    }
  }

  async upload(type: DocumentType, chosen: File): Promise<void> {
    if (this.uploading() !== null) {
      return;
    }
    const file = await shrinkImage(chosen);
    if (!(await this.confirmUpload.confirm(type, file))) {
      return;
    }
    this.setError(type, null);
    this.uploading.set(type);
    try {
      const problem = await this.uploader.upload(type, file);
      if (problem === UPLOAD_CANCELLED) {
        this.snackBar.open('Envoi annulé.', 'OK', { duration: 4000 });
        return;
      }
      this.setError(type, problem);
      if (!problem) {
        this.snackBar.open(
          `Pièce déposée : ${DOCUMENT_LABELS[type]}. Elle sera vérifiée par le service des inscriptions.`,
          'OK',
          {
            duration: 5000,
          },
        );
        this.documents.reload();
      }
    } finally {
      this.uploading.set(null);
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

  private setError(type: DocumentType, message: string | null): void {
    this.errors.update((current) => {
      const next = { ...current };
      if (message) {
        next[type] = message;
      } else {
        delete next[type];
      }
      return next;
    });
  }
}
