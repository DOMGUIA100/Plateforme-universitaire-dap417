import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { CHANNELS, Payment, formatXaf } from '../../../shared/domain/payments';

/** Réponse de la boîte : commentaire (vide permis), ou `undefined` si l'agent annule. */
export type OfflineConfirmResult = { comment: string } | undefined;

/** Confirmation d'un paiement reçu hors plateforme (BF9), avec un commentaire facultatif (n° de reçu…). */
@Component({
  selector: 'app-offline-confirm-dialog',
  imports: [FormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>Confirmer le paiement {{ payment.paymentRef }}</h2>
    <form (ngSubmit)="confirm()">
      <mat-dialog-content>
        <p>
          Montant : <strong>{{ amount }}</strong> · {{ channel.label }}. L'étudiant sera prévenu et
          son dossier pourra être validé. Cette action est enregistrée à votre nom.
        </p>
        @if (channel.online) {
          <p class="warning" data-testid="online-warning">
            Paiement en ligne encore en attente de l'opérateur : ne le confirmez que si vous avez la
            preuve que l'argent a été reçu.
          </p>
        }
        <mat-form-field appearance="outline" class="field">
          <mat-label>Commentaire (facultatif)</mat-label>
          <textarea
            matInput
            name="comment"
            rows="3"
            maxlength="500"
            cdkFocusInitial
            [ngModel]="comment()"
            (ngModelChange)="comment.set($event)"
            placeholder="Ex. : reçu de caisse n° 2026-0412"
            data-testid="offline-comment"
          ></textarea>
          <mat-hint align="end">{{ comment().length }} / 500</mat-hint>
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Annuler</button>
        <button mat-flat-button type="submit" data-testid="offline-confirm">
          Confirmer la réception
        </button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .field {
      width: 100%;
    }
    .warning {
      padding: 8px 12px;
      border-radius: 8px;
      background: var(--app-warning-container);
      color: var(--app-on-warning-container);
    }
  `,
})
export class OfflineConfirmDialog {
  private readonly ref = inject(MatDialogRef<OfflineConfirmDialog, OfflineConfirmResult>);
  protected readonly payment = inject<Payment>(MAT_DIALOG_DATA);
  protected readonly channel = CHANNELS[this.payment.channel];
  protected readonly amount = formatXaf(this.payment.amount);
  protected readonly comment = signal('');

  protected confirm(): void {
    this.ref.close({ comment: this.comment().trim() });
  }
}
