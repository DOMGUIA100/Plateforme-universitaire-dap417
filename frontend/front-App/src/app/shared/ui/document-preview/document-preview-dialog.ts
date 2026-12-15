import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

import { toUserError } from '../../../core/errors/user-error';
import { DocumentDownloader, StudentDocument } from '../../domain/documents';

export interface DocumentPreviewData {
  document: Pick<StudentDocument, 'id' | 'originalFilename' | 'mimeType'>;
  /** Nom lisible de la pièce (« Photo d'identité »). */
  label: string;
  /** Vrai si l'agent peut encore marquer la pièce depuis l'aperçu. */
  canReview: boolean;
}

export type DocumentPreviewResult = 'CONFORME' | 'NON_CONFORME' | undefined;

/**
 * Aperçu d'une pièce sans quitter la page : image affichée telle quelle, PDF dans un cadre.
 * Le fichier passe par HttpClient (jeton), puis est montré depuis une adresse `blob:` locale.
 */
@Component({
  selector: 'app-document-preview-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule, MatProgressSpinnerModule],
  template: `
    <h2 mat-dialog-title>{{ data.label }}</h2>
    <mat-dialog-content class="content">
      <p class="muted small">{{ data.document.originalFilename }}</p>
      @if (error(); as message) {
        <p class="alert" role="alert" data-testid="preview-error">{{ message }}</p>
      } @else if (url(); as source) {
        @if (isImage) {
          <img
            [src]="source"
            [alt]="'Aperçu : ' + data.label"
            class="frame"
            data-testid="preview-image"
          />
        } @else {
          <iframe
            [src]="source"
            [title]="'Aperçu : ' + data.label"
            class="frame pdf"
            data-testid="preview-pdf"
          ></iframe>
        }
      } @else {
        <div class="loading" role="status">
          <mat-spinner diameter="32" aria-hidden="true" />
          <span>Chargement de la pièce…</span>
        </div>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button
        mat-button
        type="button"
        (click)="download()"
        [disabled]="downloader.isDownloading(data.document.id)"
      >
        <mat-icon>download</mat-icon>
        {{ downloader.isDownloading(data.document.id) ? 'Téléchargement…' : 'Télécharger' }}
      </button>
      @if (data.canReview) {
        <button
          mat-button
          type="button"
          (click)="close('NON_CONFORME')"
          data-testid="preview-refuse"
        >
          Refuser la pièce…
        </button>
        <button
          mat-flat-button
          type="button"
          (click)="close('CONFORME')"
          data-testid="preview-accept"
        >
          Marquer conforme
        </button>
      } @else {
        <button mat-flat-button type="button" mat-dialog-close>Fermer</button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .content {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .frame {
      display: block;
      width: 100%;
      max-height: 70vh;
      object-fit: contain;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 8px;
    }
    .pdf {
      height: 70vh;
    }
    .loading {
      display: flex;
      align-items: center;
      gap: 12px;
      padding: 24px 0;
    }
  `,
})
export class DocumentPreviewDialog {
  protected readonly data = inject<DocumentPreviewData>(MAT_DIALOG_DATA);
  private readonly ref =
    inject<MatDialogRef<DocumentPreviewDialog, DocumentPreviewResult>>(MatDialogRef);
  protected readonly downloader = inject(DocumentDownloader);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly isImage = this.data.document.mimeType.startsWith('image/');
  protected readonly url = signal<SafeResourceUrl | null>(null);
  protected readonly error = signal<string | null>(null);
  private objectUrl: string | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      if (this.objectUrl) {
        URL.revokeObjectURL(this.objectUrl);
      }
    });
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const blob = await this.downloader.fetch(this.data.document);
      this.objectUrl = URL.createObjectURL(blob);
      // Adresse blob: créée ici à partir de la réponse du service : sûre pour <img> et <iframe>.
      this.url.set(this.sanitizer.bypassSecurityTrustResourceUrl(this.objectUrl));
    } catch (error) {
      const failure = toUserError(error);
      this.error.set(`${failure.title} : ${failure.message}`);
    }
  }

  protected download(): void {
    void this.downloader.download({
      id: this.data.document.id,
      originalFilename: this.data.document.originalFilename,
    });
  }

  protected close(result: DocumentPreviewResult): void {
    this.ref.close(result);
  }
}
