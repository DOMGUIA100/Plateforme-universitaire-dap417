import { HttpClient } from '@angular/common/http';
import { Component, ElementRef, inject, isDevMode, signal } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatCardModule } from '@angular/material/card';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import { UserError, toUserError } from '../../../core/errors/user-error';
import { APP_NAME } from '../../../core/layout/page-title.strategy';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import { EMAIL_PATTERN, errorMessage, focusFirstInvalid } from '../form-errors';
import { Cooldown, waitLabel } from '../../../core/errors/cooldown';

/** « Mot de passe oublié » : envoie un lien de réinitialisation, sans révéler si l'adresse a un compte. */
@Component({
  selector: 'app-forgot-password-page',
  imports: [
    ReactiveFormsModule,
    RouterLink,
    MatCardModule,
    MatFormFieldModule,
    MatInputModule,
    MatButtonModule,
    ErrorReference,
  ],
  template: `
    <main class="page" id="contenu">
      <mat-card class="card" appearance="outlined">
        <mat-card-content>
          <p class="app-name">{{ appName }}</p>
          <h1>Mot de passe oublié</h1>

          @if (sentTo(); as email) {
            <div class="notice" role="status" data-testid="forgot-sent">
              <p>
                Si un compte existe pour <strong>{{ email }}</strong>, un e-mail vient de lui être
                envoyé avec un lien pour choisir un nouveau mot de passe. Ce lien est valable 30
                minutes.
              </p>
              <p>Pensez à regarder dans vos courriers indésirables.</p>
              @if (devMode) {
                <p class="reference">
                  Développement : les e-mails sont visibles dans MailHog (http://localhost:8025).
                </p>
              }
            </div>
            <p class="switch"><a routerLink="/connexion">Retour à la connexion</a></p>
          } @else {
            <p>
              Indiquez l'adresse e-mail de votre compte : nous vous enverrons un lien pour choisir
              un nouveau mot de passe.
            </p>
            @if (failure(); as failure) {
              <div class="alert" role="alert" data-testid="forgot-error">
                <p>{{ failure.message }}</p>
                @if (failure.correlationId) {
                  <app-error-reference [id]="failure.correlationId" />
                }
              </div>
            }
            <form
              [formGroup]="form"
              (ngSubmit)="submit()"
              novalidate
              aria-label="Mot de passe oublié"
            >
              <mat-form-field appearance="outline">
                <mat-label>Adresse e-mail</mat-label>
                <input
                  matInput
                  formControlName="email"
                  type="email"
                  autocomplete="username"
                  inputmode="email"
                  required
                  data-testid="forgot-email"
                />
                <mat-hint>Celle utilisée pour créer votre compte.</mat-hint>
                @if (form.controls.email.invalid) {
                  <mat-error>{{ message() }}</mat-error>
                }
              </mat-form-field>
              <button
                mat-flat-button
                class="submit"
                type="submit"
                [disabled]="submitting() || cooldown.remaining() > 0"
                data-testid="forgot-submit"
              >
                @if (cooldown.remaining() > 0) {
                  {{ waitLabel(cooldown.remaining()) }}
                } @else {
                  {{ submitting() ? 'Envoi…' : 'Recevoir le lien' }}
                }
              </button>
            </form>
            <p class="switch"><a routerLink="/connexion">Retour à la connexion</a></p>
          }
        </mat-card-content>
      </mat-card>
    </main>
  `,
  styleUrl: '../auth-layout.scss',
})
export class ForgotPasswordPage {
  private readonly http = inject(HttpClient);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected readonly appName = APP_NAME;
  protected readonly devMode = isDevMode();
  protected readonly submitting = signal(false);
  protected readonly failure = signal<UserError | null>(null);
  protected readonly cooldown = new Cooldown();
  protected readonly waitLabel = waitLabel;
  protected readonly sentTo = signal<string | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    email: ['', [Validators.required, Validators.pattern(EMAIL_PATTERN)]],
  });

  protected message(): string {
    return errorMessage(this.form.controls.email, "L'adresse e-mail");
  }

  submit(): void {
    if (this.submitting() || this.cooldown.remaining() > 0) {
      return;
    }
    this.failure.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    const email = this.form.getRawValue().email.trim();
    this.submitting.set(true);
    this.http
      .post('/api/auth/password/forgot', { email })
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: () => this.sentTo.set(email),
        error: (error: unknown) => {
          const failure = toUserError(error);
          this.cooldown.start(failure.retryAfter);
          this.failure.set(failure);
        },
      });
  }
}
