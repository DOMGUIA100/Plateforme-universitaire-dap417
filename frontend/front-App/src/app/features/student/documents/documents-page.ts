import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { SessionService } from '../../../core/auth/session.service';
import { toUserError } from '../../../core/errors/user-error';
import {
  ACCEPT_ATTRIBUTE,
  DOCUMENT_LABELS,
  DOCUMENT_TYPES,
  DocumentDownloader,
  DocumentType,
  StudentDocument,
  checkDocumentFile,
  compliantCount,
  formatSize,
  latestByType,
} from '../../../shared/domain/documents';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { EmptyState } from '../../../shared/ui/empty-state/empty-state';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';

/**
 * Pièces justificatives (BF3) : une carte par pièce exigée, avec son état de vérification.
 * Déposer à nouveau une pièce la remplace (seule la plus récente compte). Les règles de fichier
 * du service (PDF, JPEG, PNG, 5 Mo) sont vérifiées avant l'envoi ; ses refus s'affichent quand même.
 */
@Component({
  selector: 'app-documents-page',
  imports: [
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
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly downloader = inject(DocumentDownloader);
  private readonly userId = inject(SessionService).session()?.userId;

  protected readonly types = DOCUMENT_TYPES;
  protected readonly labels = DOCUMENT_LABELS;
  protected readonly accept = ACCEPT_ATTRIBUTE;
  protected readonly size = formatSize;

  protected readonly documents = httpResource<StudentDocument[]>(() =>
    this.userId ? `/api/students/${this.userId}/documents` : undefined,
  );

  /** 404 : pas encore de profil étudiant. */
  protected readonly noProfile = computed(() => {
    const error = this.documents.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  protected readonly latest = computed(() =>
    this.documents.hasValue() ? latestByType(this.documents.value()) : new Map<DocumentType, StudentDocument>(),
  );
  protected readonly compliant = computed(() =>
    this.documents.hasValue() ? compliantCount(this.documents.value()) : 0,
  );

  /** Pièce en cours d'envoi, et message d'erreur par pièce. */
  protected readonly uploading = signal<DocumentType | null>(null);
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

  async upload(type: DocumentType, file: File): Promise<void> {
    const problem = checkDocumentFile(file);
    this.setError(type, problem);
    if (problem) {
      return;
    }
    const body = new FormData();
    body.append('docType', type);
    body.append('file', file, file.name);
    this.uploading.set(type);
    try {
      await firstValueFrom(this.http.post<StudentDocument>('/api/students/me/documents', body));
      this.snackBar.open(`${DOCUMENT_LABELS[type]} déposée : elle sera vérifiée par le service des inscriptions.`, 'OK', {
        duration: 5000,
      });
      this.documents.reload();
    } catch (error) {
      this.setError(type, toUserError(error).message);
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
