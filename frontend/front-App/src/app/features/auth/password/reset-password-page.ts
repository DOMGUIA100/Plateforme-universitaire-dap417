import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, inject, input, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { UserError, toUserError } from '../../../core/errors/user-error';
import { APP_NAME } from '../../../core/layout/page-title.strategy';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import {
  applyServerFieldErrors,
  errorMessage,
  focusFirstInvalid,
  maxUtf8Bytes,
  sameAs,
} from '../form-errors';
import { PasswordStrength } from '../../../shared/ui/password-strength/password-strength';
import { FormErrorSummary } from '../../../shared/ui/form-error-summary/form-error-summary';

/** Nouveau mot de passe choisi depuis le lien reçu par e-mail (`?token=…`). */
@Component({
  selector: 'app-reset-password-page',
  imports: [
    FormErrorSummary,
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    ErrorReference,
    PasswordStrength,
  ],
  template: `
    <main class="page" id="contenu">
      <mat-card class="card" appearance="outlined">
        <mat-card-content>
          <p class="app-name">{{ appName }}</p>
          <h1>Nouveau mot de passe</h1>

          @if (!token()) {
            <p class="alert" role="alert" data-testid="reset-no-token">
              Ce lien est incomplet. Ouvrez le lien reçu par e-mail tel quel, ou demandez-en un
              nouveau.
            </p>
            <p class="switch"><a routerLink="/mot-de-passe-oublie">Demander un nouveau lien</a></p>
          } @else {
            @if (failure(); as failure) {
              <div class="alert" role="alert" data-testid="reset-error">
                <p>{{ failure.message }}</p>
                @if (failure.code === 'INVALID_RESET_TOKEN') {
                  <p><a routerLink="/mot-de-passe-oublie">Demander un nouveau lien</a></p>
                } @else if (failure.correlationId) {
                  <app-error-reference [id]="failure.correlationId" />
                }
              </div>
            }
            <form
              [formGroup]="form"
              (ngSubmit)="submit()"
              novalidate
              aria-label="Nouveau mot de passe"
            >
              <app-form-error-summary
                [form]="form"
                [labels]="summaryLabels"
                [messageOf]="summaryMessage"
              />
              <mat-form-field appearance="outline">
                <mat-label>Nouveau mot de passe</mat-label>
                <input
                  matInput
                  formControlName="newPassword"
                  type="password"
                  autocomplete="new-password"
                  required
                  data-testid="reset-password"
                />
                <mat-hint>8 caractères au moins.</mat-hint>
                @if (form.controls.newPassword.invalid) {
                  <mat-error>{{ message('newPassword') }}</mat-error>
                }
              </mat-form-field>
              <app-password-strength [value]="form.controls.newPassword.value" />
              <mat-form-field appearance="outline">
                <mat-label>Confirmer le mot de passe</mat-label>
                <input
                  matInput
                  formControlName="confirmPassword"
                  type="password"
                  autocomplete="new-password"
                  required
                  data-testid="reset-confirm"
                />
                @if (form.controls.confirmPassword.invalid) {
                  <mat-error>{{ message('confirmPassword') }}</mat-error>
                }
              </mat-form-field>
              <button
                mat-flat-button
                class="submit"
                type="submit"
                [disabled]="submitting()"
                data-testid="reset-submit"
              >
                {{ submitting() ? 'Enregistrement…' : 'Enregistrer mon nouveau mot de passe' }}
              </button>
            </form>
          }
        </mat-card-content>
      </mat-card>
    </main>
  `,
  styleUrl: '../auth-layout.scss',
})
export class ResetPasswordPage {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly summary = viewChild(FormErrorSummary);
  protected readonly summaryLabels = {
    newPassword: 'Nouveau mot de passe',
    confirmPassword: 'Confirmation du mot de passe',
  };
  protected readonly summaryMessage = (name: string) =>
    this.message(name as 'newPassword' | 'confirmPassword');

  /** Jeton du lien reçu par e-mail (paramètre d'URL). */
  readonly token = input<string>();

  protected readonly appName = APP_NAME;
  protected readonly submitting = signal(false);
  protected readonly failure = signal<UserError | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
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

  protected message(field: 'newPassword' | 'confirmPassword'): string {
    return errorMessage(this.form.controls[field], 'Le mot de passe');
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
    this.submitting.set(true);
    this.http
      .post('/api/auth/password/reset', {
        token: this.token(),
        newPassword: this.form.getRawValue().newPassword,
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => void this.router.navigate(['/connexion'], { queryParams: { reinitialise: 1 } }),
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
