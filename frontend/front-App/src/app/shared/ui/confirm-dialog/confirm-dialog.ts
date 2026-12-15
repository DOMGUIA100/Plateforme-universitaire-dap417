import { Component, Injectable, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';
import { firstValueFrom } from 'rxjs';

export interface ConfirmData {
  title: string;
  /** Ce que fait l'action, en une phrase. */
  message: string;
  /** Qui sera prévenu (« L'étudiant reçoit une notification et un e-mail. »). */
  notified?: string;
  /** Vrai quand l'action ne peut pas être annulée ensuite. */
  definitive?: boolean;
  confirmLabel: string;
}

/**
 * Point 11 : confirmation avant une action définitive. Dit ce qui va se passer, qui est prévenu et
 * si l'on peut revenir en arrière. Le bouton par défaut est « Annuler » : Entrée ne valide pas par
 * mégarde.
 */
@Component({
  selector: 'app-confirm-dialog',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <mat-dialog-content>
      <p data-testid="confirm-message">{{ data.message }}</p>
      @if (data.notified) {
        <p class="line" data-testid="confirm-notified">
          <mat-icon aria-hidden="true">notifications</mat-icon>
          <span>{{ data.notified }}</span>
        </p>
      }
      @if (data.definitive) {
        <p class="line definitive" data-testid="confirm-definitive">
          <mat-icon aria-hidden="true">warning</mat-icon>
          <span>Cette action est définitive : elle ne pourra pas être annulée.</span>
        </p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button
        mat-button
        type="button"
        [mat-dialog-close]="false"
        cdkFocusInitial
        data-testid="confirm-cancel"
      >
        Annuler
      </button>
      <button mat-flat-button type="button" [mat-dialog-close]="true" data-testid="confirm-ok">
        {{ data.confirmLabel }}
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .line {
      display: flex;
      gap: 8px;
      align-items: flex-start;
    }
    .definitive {
      padding: 8px 12px;
      border-radius: 8px;
      background: var(--app-warning-container);
      color: var(--app-on-warning-container);
    }
  `,
})
export class ConfirmDialog {
  protected readonly data = inject<ConfirmData>(MAT_DIALOG_DATA);
  protected readonly ref = inject(MatDialogRef<ConfirmDialog, boolean>);
}

/** Ouvre la confirmation ; résout à `true` seulement si l'utilisateur a confirmé. */
@Injectable({ providedIn: 'root' })
export class Confirmation {
  private readonly dialog = inject(MatDialog);

  async ask(data: ConfirmData): Promise<boolean> {
    const ref = this.dialog.open<ConfirmDialog, ConfirmData, boolean>(ConfirmDialog, {
      data,
      width: '480px',
      maxWidth: '95vw',
    });
    return (await firstValueFrom(ref.afterClosed())) === true;
  }
}
