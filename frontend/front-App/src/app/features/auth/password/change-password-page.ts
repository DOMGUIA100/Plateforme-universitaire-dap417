import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { finalize } from 'rxjs';

import { UserError, toUserError } from '../../../core/errors/user-error';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import {
  applyServerFieldErrors,
  errorMessage,
  focusFirstInvalid,
  maxUtf8Bytes,
  sameAs,
} from '../form-errors';
import { PasswordStrength } from '../../../shared/ui/password-strength/password-strength';
import { HasUnsavedChanges, warnBeforeUnload } from '../../../core/forms/unsaved-changes';
import { FormErrorSummary } from '../../../shared/ui/form-error-summary/form-error-summary';

type Field = 'currentPassword' | 'newPassword' | 'confirmPassword';

/** Changement du mot de passe par l'utilisateur connecté (tous les rôles) : l'ancien est exigé. */
@Component({
  selector: 'app-change-password-page',
  imports: [
    FormErrorSummary,
    ReactiveFormsModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    ErrorReference,
    PasswordStrength,
  ],
  template: `
    <header class="page-header">
      <h1>Changer mon mot de passe</h1>
    </header>
    <section class="card" aria-labelledby="titre-mdp">
      <h2 id="titre-mdp">Nouveau mot de passe</h2>
      @if (failure(); as failure) {
        <div class="alert" role="alert" data-testid="password-error">
          <p>{{ failure.message }}</p>
          @if (failure.correlationId) {
            <app-error-reference [id]="failure.correlationId" />
          }
        </div>
      }
      <form
        class="form"
        [formGroup]="form"
        (ngSubmit)="submit()"
        novalidate
        aria-label="Changer mon mot de passe"
      >
        <app-form-error-summary
          [form]="form"
          [labels]="summaryLabels"
          [messageOf]="summaryMessage"
        />
        <mat-form-field appearance="outline">
          <mat-label>Mot de passe actuel</mat-label>
          <input
            matInput
            formControlName="currentPassword"
            type="password"
            autocomplete="current-password"
            required
            data-testid="password-current"
          />
          @if (form.controls.currentPassword.invalid) {
            <mat-error>{{ message('currentPassword') }}</mat-error>
          }
        </mat-form-field>
        <mat-form-field appearance="outline">
          <mat-label>Nouveau mot de passe</mat-label>
          <input
            matInput
            formControlName="newPassword"
            type="password"
            autocomplete="new-password"
            required
            data-testid="password-new"
          />
          <mat-hint>8 caractères au moins.</mat-hint>
          @if (form.controls.newPassword.invalid) {
            <mat-error>{{ message('newPassword') }}</mat-error>
          }
        </mat-form-field>
        <app-password-strength [value]="form.controls.newPassword.value" />
        <mat-form-field appearance="outline">
          <mat-label>Confirmer le nouveau mot de passe</mat-label>
          <input
            matInput
            formControlName="confirmPassword"
            type="password"
            autocomplete="new-password"
            required
            data-testid="password-confirm"
          />
          @if (form.controls.confirmPassword.invalid) {
            <mat-error>{{ message('confirmPassword') }}</mat-error>
          }
        </mat-form-field>
        <div class="actions">
          <button
            mat-flat-button
            type="submit"
            [disabled]="submitting()"
            data-testid="password-submit"
          >
            {{ submitting() ? 'Enregistrement…' : 'Changer mon mot de passe' }}
          </button>
        </div>
      </form>
    </section>
  `,
  styleUrls: ['../../../shared/ui/page.scss'],
  styles: `
    .form {
      display: flex;
      flex-direction: column;
      gap: 4px;
      max-width: 420px;
    }
  `,
})
export class ChangePasswordPage implements HasUnsavedChanges {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly summary = viewChild(FormErrorSummary);
  protected readonly summaryLabels = {
    currentPassword: 'Mot de passe actuel',
    newPassword: 'Nouveau mot de passe',
    confirmPassword: 'Confirmation du nouveau mot de passe',
  };
  protected readonly summaryMessage = (name: string) => this.message(name as Field);

  protected readonly submitting = signal(false);
  protected readonly failure = signal<UserError | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    currentPassword: ['', Validators.required],
    newPassword: [
      '',
      [Validators.required, Validators.minLength(8), Validators.maxLength(72), maxUtf8Bytes(72)],
    ],
    confirmPassword: ['', [Validators.required, sameAs('newPassword')]],
  });

  constructor() {
    this.form.controls.newPassword.valueChanges.subscribe(() =>
      this.form.controls.confirmPassword.updateValueAndValidity({ emitEvent: false }),
    );
  }

  protected message(field: Field): string {
    return errorMessage(
      this.form.controls[field],
      field === 'currentPassword' ? 'Le mot de passe actuel' : 'Le mot de passe',
    );
  }

  private readonly unloadWarning = warnBeforeUnload(() => this.hasUnsavedChanges());

  hasUnsavedChanges(): boolean {
    return this.form.dirty;
  }

  submit(): void {
    if (this.submitting()) {
      return;
    }
    this.failure.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.summary()?.show();
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    const { currentPassword, newPassword } = this.form.getRawValue();
    this.submitting.set(true);
    this.http
      .post('/api/auth/password', { currentPassword, newPassword })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => {
          this.form.reset();
          this.snackBar.open(
            'Mot de passe changé. Utilisez-le à votre prochaine connexion.',
            'OK',
            { duration: 6000 },
          );
        },
        error: (error: unknown) => {
          const failure = toUserError(error);
          if (
            failure.status === 422 &&
            failure.fieldErrors.length &&
            !applyServerFieldErrors(this.form, failure.fieldErrors).length
          ) {
            focusFirstInvalid(this.host.nativeElement);
            return;
          }
          this.failure.set(failure);
        },
      });
  }
}
