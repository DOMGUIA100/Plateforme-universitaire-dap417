import { Component, DestroyRef, Injectable, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialog, MatDialogModule } from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { DomSanitizer, SafeUrl } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';

import { DOCUMENT_LABELS, DocumentType, checkDocumentFile, formatSize } from '../../domain/documents';

interface UploadConfirmData {
  type: DocumentType;
  file: File;
}

/** Vérification avant l'envoi : l'étudiant voit son fichier et confirme qu'il est lisible et complet. */
@Component({
  selector: 'app-upload-confirm-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>Vérifiez votre fichier</h2>
    <mat-dialog-content class="content">
      <p>
        <strong>{{ label }}</strong> — {{ data.file.name }} ({{ size }})
      </p>
      @if (imageUrl) {
        <img [src]="imageUrl" [alt]="'Aperçu : ' + label" class="preview" data-testid="upload-preview" />
      } @else {
        <p class="pdf">
          <mat-icon aria-hidden="true">picture_as_pdf</mat-icon>
          Fichier PDF : ouvrez-le sur votre appareil pour vérifier qu'il est complet avant de l'envoyer.
        </p>
      }
      <p class="check-title">Avant d'envoyer, vérifiez :</p>
      <ul>
        <li>que c'est bien la pièce « {{ label }} » ;</li>
        <li>que le document est entier et que tous les textes sont lisibles ;</li>
        <li>qu'il est à votre nom et en cours de validité.</li>
      </ul>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" [mat-dialog-close]="false" data-testid="cancel-upload">Choisir un autre fichier</button>
      <button mat-flat-button type="button" [mat-dialog-close]="true" cdkFocusInitial data-testid="confirm-upload">
        <mat-icon>send</mat-icon>
        Envoyer ce fichier
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .content {
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .preview {
      display: block;
      max-width: 100%;
      max-height: 50vh;
      object-fit: contain;
      border: 1px solid var(--mat-sys-outline-variant);
      border-radius: 8px;
    }
    .pdf {
      display: flex;
      gap: 8px;
      align-items: center;
    }
    .check-title {
      margin: 8px 0 0;
      font: var(--mat-sys-title-small);
    }
    ul {
      margin: 0;
    }
  `,
})
export class UploadConfirmDialog {
  protected readonly data = inject<UploadConfirmData>(MAT_DIALOG_DATA);
  protected readonly label = DOCUMENT_LABELS[this.data.type];
  protected readonly size = formatSize(this.data.file.size);
  protected readonly imageUrl: SafeUrl | null = null;

  constructor() {
    if (this.data.file.type.startsWith('image/')) {
      const url = URL.createObjectURL(this.data.file);
      // Adresse blob: créée par la page à partir du fichier choisi par l'utilisateur.
      this.imageUrl = inject(DomSanitizer).bypassSecurityTrustUrl(url);
      inject(DestroyRef).onDestroy(() => URL.revokeObjectURL(url));
    }
  }
}

/**
 * Demande à l'étudiant de vérifier son fichier avant l'envoi.
 * Un fichier refusé d'avance (type, taille) passe sans confirmation : l'envoi affiche alors l'erreur.
 */
@Injectable({ providedIn: 'root' })
export class UploadConfirm {
  private readonly dialog = inject(MatDialog);

  async confirm(type: DocumentType, file: File): Promise<boolean> {
    if (checkDocumentFile(file)) {
      return true;
    }
    const ref = this.dialog.open<UploadConfirmDialog, UploadConfirmData, boolean>(UploadConfirmDialog, {
      data: { type, file },
      width: '560px',
      maxWidth: '95vw',
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }
}
