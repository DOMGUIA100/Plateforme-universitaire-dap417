import { AbstractControl, FormGroup, ValidationErrors, ValidatorFn } from '@angular/forms';

import { Problem } from '../../core/api/api-models';

/**
 * Place les erreurs par champ renvoyées par le serveur (422, champ `errors` du contrat)
 * sous les champs correspondants. L'erreur disparaît dès que l'utilisateur modifie le champ
 * (les validateurs sont rejoués). Renvoie les messages qui ne correspondent à aucun champ.
 */
export function applyServerFieldErrors(form: FormGroup, errors: Problem['errors']): string[] {
  const unmatched: string[] = [];
  for (const { field, message } of errors ?? []) {
    const control = form.get(field);
    if (control) {
      control.setErrors({ ...(control.errors ?? {}), server: message });
      control.markAsTouched();
    } else {
      unmatched.push(message);
    }
  }
  return unmatched;
}

/** Même règle que le serveur : au moins un point après l'arobase (`a@b` est refusé). */
export const EMAIL_PATTERN = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

/** BCrypt ne prend en compte que 72 octets : 40 caractères accentués suffisent à les dépasser. */
export const maxUtf8Bytes =
  (max: number): ValidatorFn =>
  (control: AbstractControl): ValidationErrors | null => {
    const value = typeof control.value === 'string' ? control.value : '';
    return new TextEncoder().encode(value).length > max ? { maxBytes: { max } } : null;
  };

/** Le champ de confirmation doit être identique au mot de passe. */
export const sameAs =
  (otherField: string): ValidatorFn =>
  (control: AbstractControl): ValidationErrors | null => {
    const other = control.parent?.get(otherField);
    return other && control.value !== other.value ? { mismatch: true } : null;
  };

/** Message de la première erreur d'un champ, pour `<mat-error>`. */
export function errorMessage(control: AbstractControl | null, label: string): string {
  const errors = control?.errors;
  if (!errors) {
    return '';
  }
  if (errors['server']) return errors['server'] as string;
  if (errors['required']) return `${label} est obligatoire.`;
  if (errors['email'] || errors['pattern'])
    return "L'adresse e-mail n'est pas valide (exemple : nom@univ.cm).";
  if (errors['minlength'])
    return `${label} doit contenir au moins ${errors['minlength'].requiredLength} caractères.`;
  if (errors['maxlength'])
    return `${label} est trop long (${errors['maxlength'].requiredLength} caractères au plus).`;
  if (errors['maxBytes'])
    return `${label} est trop long (72 octets au plus ; les lettres accentuées en comptent 2).`;
  if (errors['mismatch']) return 'Les deux mots de passe ne sont pas identiques.';
  return `${label} n'est pas valide.`;
}

/**
 * Place le focus sur le premier champ en erreur (clavier et lecteur d'écran, WCAG 3.3.1).
 * Différé d'un tour : une erreur venant du serveur n'est visible (classe ng-invalid) qu'après le rendu.
 */
export function focusFirstInvalid(root: HTMLElement): void {
  setTimeout(() =>
    root.querySelector<HTMLElement>('input.ng-invalid, [aria-invalid="true"]')?.focus(),
  );
}
