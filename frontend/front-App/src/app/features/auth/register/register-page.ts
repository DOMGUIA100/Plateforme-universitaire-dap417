import { Component, ElementRef, inject, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthApi, sessionFromAuthResponse } from '../../../core/auth/auth-api';
import { SessionService } from '../../../core/auth/session.service';
import { UserError, toUserError } from '../../../core/errors/user-error';
import { homePathFor } from '../../../core/layout/navigation';
import { APP_NAME } from '../../../core/layout/page-title.strategy';
import {
  EMAIL_PATTERN,
  applyServerFieldErrors,
  errorMessage,
  focusFirstInvalid,
  maxUtf8Bytes,
  sameAs,
} from '../form-errors';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import { Cooldown, waitLabel } from '../../../core/errors/cooldown';
import { PasswordStrength } from '../../../shared/ui/password-strength/password-strength';
import { FormErrorSummary } from '../../../shared/ui/form-error-summary/form-error-summary';

type Field = 'firstName' | 'lastName' | 'email' | 'password' | 'confirmPassword';

const LABELS: Record<Field, string> = {
  firstName: 'Le prénom',
  lastName: 'Le nom',
  email: "L'adresse e-mail",
  password: 'Le mot de passe',
  confirmPassword: 'La confirmation',
};

/**
 * Création de compte étudiant (cahier §11.1, BF1). Mêmes règles que le serveur (contrat : RegisterRequest),
 * pour corriger avant l'envoi ; les erreurs du serveur (409, 422) s'affichent quand même sous le bon champ.
 * Le compte créé est toujours étudiant et l'utilisateur est connecté aussitôt (201 + jeton).
 */
@Component({
  selector: 'app-register-page',
  imports: [
    FormErrorSummary,
    ErrorReference,
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    PasswordStrength,
  ],
  templateUrl: './register-page.html',
  styleUrl: '../auth-layout.scss',
})
export class RegisterPage {
  private readonly api = inject(AuthApi);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly summary = viewChild(FormErrorSummary);
  protected readonly summaryLabels = {
    firstName: 'Prénom',
    lastName: 'Nom',
    email: 'Adresse e-mail',
    password: 'Mot de passe',
    confirmPassword: 'Confirmation du mot de passe',
  };
  protected readonly summaryMessage = (name: string) => this.message(name as Field);
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  protected readonly appName = APP_NAME;
  protected readonly submitting = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly failure = signal<UserError | null>(null);
  protected readonly cooldown = new Cooldown();
  protected readonly waitLabel = waitLabel;
  /** 409 : l'adresse a déjà un compte ; on propose de se connecter. */
  protected readonly emailTaken = signal(false);

  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.maxLength(100)]],
    email: [
      '',
      [Validators.required, Validators.maxLength(255), Validators.pattern(EMAIL_PATTERN)],
    ],
    password: [
      '',
      [Validators.required, Validators.minLength(8), Validators.maxLength(72), maxUtf8Bytes(72)],
    ],
    confirmPassword: ['', [Validators.required, sameAs('password')]],
  });

  constructor() {
    // La confirmation est revérifiée quand le mot de passe change.
    this.form.controls.password.valueChanges.subscribe(() =>
      this.form.controls.confirmPassword.updateValueAndValidity({ emitEvent: false }),
    );
  }

  protected message(field: Field): string {
    return errorMessage(this.form.controls[field], LABELS[field]);
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  submit(): void {
    if (this.submitting() || this.cooldown.remaining() > 0) {
      return;
    }
    this.failure.set(null);
    this.emailTaken.set(false);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.summary()?.show();
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    const { firstName, lastName, email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.api
      .register({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
      })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (response) => {
          const session = sessionFromAuthResponse(response);
          this.session.start(session);
          this.snackBar.open('Votre compte est créé. Bienvenue !', 'OK', { duration: 5000 });
          void this.router.navigateByUrl(homePathFor(session.role));
        },
        error: (error: unknown) => this.showError(error),
      });
  }

  private showError(error: unknown): void {
    const failure = toUserError(error);
    if (failure.status === 409) {
      this.emailTaken.set(true);
      applyServerFieldErrors(this.form, [{ field: 'email', message: failure.message }]);
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    if (failure.status === 422 && failure.fieldErrors.length) {
      const unmatched = applyServerFieldErrors(this.form, failure.fieldErrors);
      if (!unmatched.length) {
        focusFirstInvalid(this.host.nativeElement);
        return;
      }
    }
    this.cooldown.start(failure.retryAfter);
    this.failure.set(failure);
    setTimeout(() => this.alertBox()?.nativeElement.focus());
  }
}
