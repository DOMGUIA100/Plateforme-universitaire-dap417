import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import {
  AbstractControl,
  NonNullableFormBuilder,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';

import type { Schemas } from '../../../core/api/api-models';
import { SessionService } from '../../../core/auth/session.service';
import { UserError, toUserError } from '../../../core/errors/user-error';
import { Student } from '../../../shared/domain/enrollments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { applyServerFieldErrors, focusFirstInvalid } from '../../auth/form-errors';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';

type ProfileRequest = Schemas['ProfileRequest'];
type Field = 'firstName' | 'lastName' | 'birthDate' | 'phone' | 'address';

/** Même règle que le contrat (ProfileRequest.phone). */
export const PHONE_PATTERN = /^[+0-9() .-]{6,30}$/;

/** Date de naissance : passée, et pas avant 1900. */
export function pastDate(control: AbstractControl): ValidationErrors | null {
  const value = control.value as string;
  if (!value) {
    return null;
  }
  const time = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(time) || time >= Date.now() || time < Date.parse('1900-01-01T00:00:00Z')) {
    return { pastDate: true };
  }
  return null;
}

const MESSAGES: Record<Field, { label: string; invalid: string }> = {
  firstName: { label: 'Le prénom', invalid: 'Le prénom est trop long (100 caractères au plus).' },
  lastName: { label: 'Le nom', invalid: 'Le nom est trop long (100 caractères au plus).' },
  birthDate: {
    label: 'La date de naissance',
    invalid: 'La date de naissance doit être une date passée.',
  },
  phone: {
    label: 'Le téléphone',
    invalid: 'Numéro invalide : chiffres, espaces et + uniquement (exemple : +237 6 90 00 00 00).',
  },
  address: { label: "L'adresse", invalid: "L'adresse est trop longue (500 caractères au plus)." },
};

/**
 * Profil étudiant (BF2). Sans profil, le service répond 404 : on propose alors le formulaire de création.
 * Le matricule est attribué par le serveur. Le contrat ne prévoit pas de modification : une fois créé,
 * le profil est affiché en lecture seule.
 */
@Component({
  selector: 'app-profile-page',
  imports: [
    ErrorReference,
    DatePipe,
    ReactiveFormsModule,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    AsyncState,
    AsyncData,
  ],
  templateUrl: './profile-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './profile-page.scss'],
})
export class ProfilePage {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  protected readonly profile = httpResource<Student>(() => '/api/students/me');

  /** 404 : l'étudiant n'a pas encore de profil. */
  protected readonly missing = computed(() => {
    const error = this.profile.error();
    return error instanceof HttpErrorResponse && error.status === 404;
  });

  protected readonly submitting = signal(false);
  protected readonly failure = signal<UserError | null>(null);

  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: ['', [Validators.required, Validators.maxLength(100)]],
    lastName: ['', [Validators.required, Validators.maxLength(100)]],
    birthDate: ['', [pastDate]],
    phone: ['', [Validators.pattern(PHONE_PATTERN)]],
    address: ['', [Validators.maxLength(500)]],
  });

  constructor() {
    // Le nom du compte pré-remplit le formulaire (modifiable).
    const [firstName = '', ...rest] = inject(SessionService).displayName().split(' ');
    this.form.patchValue({ firstName, lastName: rest.join(' ') });
  }

  protected message(field: Field): string {
    const errors = this.form.controls[field].errors;
    if (!errors) {
      return '';
    }
    if (errors['server']) return errors['server'] as string;
    if (errors['required']) return `${MESSAGES[field].label} est obligatoire.`;
    return MESSAGES[field].invalid;
  }

  submit(): void {
    if (this.submitting()) {
      return;
    }
    this.failure.set(null);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      focusFirstInvalid(this.host.nativeElement);
      return;
    }
    const value = this.form.getRawValue();
    const body: ProfileRequest = {
      firstName: value.firstName.trim(),
      lastName: value.lastName.trim(),
    };
    if (value.birthDate) body.birthDate = value.birthDate;
    if (value.phone.trim()) body.phone = value.phone.trim();
    if (value.address.trim()) body.address = value.address.trim();

    this.submitting.set(true);
    this.http
      .post<Student>('/api/students/profile', body)
      .pipe(finalize(() => this.submitting.set(false)))
      .subscribe({
        next: (student) => {
          this.snackBar.open(`Profil créé. Votre matricule : ${student.matricule}.`, 'OK', {
            duration: 6000,
          });
          this.profile.set(student);
        },
        error: (error: unknown) => this.showError(error),
      });
  }

  private showError(error: unknown): void {
    const failure = toUserError(error);
    if (failure.status === 409) {
      // Profil déjà créé (autre onglet, double envoi) : on l'affiche.
      this.profile.reload();
      return;
    }
    if (failure.status === 422 && failure.fieldErrors.length) {
      const unmatched = applyServerFieldErrors(this.form, failure.fieldErrors);
      if (!unmatched.length) {
        focusFirstInvalid(this.host.nativeElement);
        return;
      }
    }
    this.failure.set(failure);
    setTimeout(() => this.alertBox()?.nativeElement.focus());
  }
}
