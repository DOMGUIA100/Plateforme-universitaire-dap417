import { Component, ElementRef, inject, input, isDevMode, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { AuthApi, sessionFromAuthResponse } from '../../../core/auth/auth-api';
import { safeReturnUrl } from '../../../core/auth/return-url';
import { SessionService } from '../../../core/auth/session.service';
import { UserError, toUserError } from '../../../core/errors/user-error';
import { homePathFor } from '../../../core/layout/navigation';
import { APP_NAME } from '../../../core/layout/page-title.strategy';
import { DemoSignIn } from '../demo-sign-in/demo-sign-in';
import {
  EMAIL_PATTERN,
  applyServerFieldErrors,
  errorMessage,
  focusFirstInvalid,
} from '../form-errors';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import { Cooldown, waitLabel } from '../../../core/errors/cooldown';

/**
 * Connexion (cahier §11.1, BF1) : validation des champs, erreurs du serveur affichées.
 * Après un 401 en cours de navigation, l'intercepteur ouvre cette page avec `?expiree=1&retour=…` :
 * un message l'explique, puis l'utilisateur revient sur la page qu'il avait demandée.
 */
@Component({
  selector: 'app-login-page',
  imports: [
    ErrorReference,
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    MatIconModule,
    DemoSignIn,
  ],
  templateUrl: './login-page.html',
  styleUrl: '../auth-layout.scss',
})
export class LoginPage {
  private readonly api = inject(AuthApi);
  private readonly session = inject(SessionService);
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  /** Paramètres d'URL posés par l'intercepteur après un 401. */
  readonly expiree = input<string>();
  readonly retour = input<string>();
  /** Posé après une réinitialisation réussie du mot de passe. */
  readonly reinitialise = input<string>();

  protected readonly appName = APP_NAME;
  protected readonly devMode = isDevMode();
  protected readonly submitting = signal(false);
  protected readonly passwordVisible = signal(false);
  protected readonly failure = signal<UserError | null>(null);
  protected readonly cooldown = new Cooldown();
  protected readonly waitLabel = waitLabel;

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.pattern(EMAIL_PATTERN)]],
    password: ['', Validators.required],
  });

  protected message(field: 'email' | 'password'): string {
    return errorMessage(
      this.form.controls[field],
      field === 'email' ? "L'adresse e-mail" : 'Le mot de passe',
    );
  }

  protected togglePassword(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  submit(): void {
    if (this.submitting() || this.cooldown.remaining() > 0) {
      return; // double clic, ou délai imposé après trop de tentatives : une seule requête
    }
    this.failure.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    const { email, password } = this.form.getRawValue();
    this.submitting.set(true);
    this.api
      .login({ email: email.trim(), password })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (response) => {
          const session = sessionFromAuthResponse(response);
          this.session.start(session);
          void this.router.navigateByUrl(safeReturnUrl(this.retour()) ?? homePathFor(session.role));
        },
        error: (error: unknown) => this.showError(error),
      });
  }

  private showError(error: unknown): void {
    const failure = toUserError(error);
    if (failure.status === 422 && failure.fieldErrors.length) {
      const unmatched = applyServerFieldErrors(this.form, failure.fieldErrors);
      if (!unmatched.length) {
        focusFirstInvalid(this.host.nativeElement);
        return;
      }
    }
    if (failure.status === 401) {
      // Identifiants refusés : on vide le mot de passe, l'adresse reste pour corriger une faute de frappe.
      this.form.controls.password.reset();
    }
    this.cooldown.start(failure.retryAfter);
    this.failure.set(failure);
    // Le message est annoncé (role="alert") et reçoit le focus pour les utilisateurs du clavier.
    setTimeout(() => this.alertBox()?.nativeElement.focus());
  }
}
