import { Component, inject } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule, MatDialogRef } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';

import { ReasonPreset } from '../../domain/reasons';

export interface ReasonDialogData {
  title: string;
  /** Phrase d'explication sous le titre. */
  message: string;
  confirmLabel: string;
  /** Motifs types proposés en un clic ; l'agent peut ensuite compléter le texte. */
  presets?: readonly ReasonPreset[];
}

/** Saisie d'un motif obligatoire (rejet d'une demande, pièce non conforme). Renvoie le motif, ou rien si annulé. */
@Component({
  selector: 'app-reason-dialog',
  imports: [ReactiveFormsModule, MatDialogModule, MatButtonModule, MatFormFieldModule, MatInputModule],
  template: `
    <h2 mat-dialog-title>{{ data.title }}</h2>
    <form [formGroup]="form" (ngSubmit)="confirm()" novalidate>
      <mat-dialog-content>
        <p>{{ data.message }}</p>
        @if (data.presets?.length) {
          <p class="presets-title" id="motifs-frequents">Motifs fréquents</p>
          <div class="presets" role="group" aria-labelledby="motifs-frequents">
            @for (preset of data.presets; track preset.label) {
              <button
                mat-stroked-button
                type="button"
                [class.chosen]="form.controls.reason.value === preset.text"
                [attr.aria-pressed]="form.controls.reason.value === preset.text"
                (click)="use(preset, field)"
                data-testid="reason-preset"
              >
                {{ preset.label }}
              </button>
            }
          </div>
        }
        <mat-form-field appearance="outline" class="field">
          <mat-label>Motif</mat-label>
          <textarea
            matInput
            formControlName="reason"
            rows="4"
            maxlength="1000"
            required
            cdkFocusInitial
            #field
            data-testid="reason-input"
          ></textarea>
          <mat-hint>Expliquez quoi corriger : l'étudiant lit ce texte tel quel.</mat-hint>
          <mat-hint align="end">{{ form.controls.reason.value.length }} / 1000</mat-hint>
          @if (form.controls.reason.invalid) {
            <mat-error>Le motif est obligatoire.</mat-error>
          }
        </mat-form-field>
      </mat-dialog-content>
      <mat-dialog-actions align="end">
        <button mat-button type="button" mat-dialog-close>Annuler</button>
        <button mat-flat-button type="submit" data-testid="reason-confirm">{{ data.confirmLabel }}</button>
      </mat-dialog-actions>
    </form>
  `,
  styles: `
    .field {
      width: 100%;
    }
    .presets-title {
      margin: 0 0 8px;
      font: var(--mat-sys-label-large);
    }
    .presets {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-bottom: 16px;
    }
    .chosen {
      background: var(--mat-sys-secondary-container);
    }
  `,
})
export class ReasonDialog {
  protected readonly data = inject<ReasonDialogData>(MAT_DIALOG_DATA);
  private readonly ref = inject<MatDialogRef<ReasonDialog, string>>(MatDialogRef);

  protected readonly form = inject(NonNullableFormBuilder).group({
    reason: ['', [Validators.required, Validators.maxLength(1000), Validators.pattern(/\S/)]],
  });

  /** Remplit le motif avec le texte type ; l'agent peut le compléter avant de valider. */
  protected use(preset: ReasonPreset, field: HTMLTextAreaElement): void {
    this.form.controls.reason.setValue(preset.text);
    field.focus();
  }

  protected confirm(): void {
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    this.ref.close(this.form.controls.reason.value.trim());
  }
}
