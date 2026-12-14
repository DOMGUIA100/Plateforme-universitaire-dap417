import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export interface PasswordCheck {
  label: string;
  ok: boolean;
  /** Seule la longueur est exigée par le service Authentification ; le reste est conseillé. */
  required: boolean;
}

export type Strength = 'vide' | 'faible' | 'moyen' | 'robuste';

const COMMON = [
  'password',
  'motdepasse',
  '12345678',
  '123456789',
  'azertyui',
  'qwertyui',
  'universite',
  'cameroun',
];

export function passwordChecks(value: string): PasswordCheck[] {
  return [
    { label: '8 caractères au moins', ok: value.length >= 8, required: true },
    {
      label: 'Une majuscule et une minuscule',
      ok: /[a-zà-ÿ]/.test(value) && /[A-ZÀ-Ý]/.test(value),
      required: false,
    },
    { label: 'Un chiffre', ok: /\d/.test(value), required: false },
    { label: 'Un caractère spécial (!, ?, #…)', ok: /[^\p{L}\d]/u.test(value), required: false },
  ];
}

/** Jauge indicative : longueur, variété des caractères, mots de passe trop courants. */
export function passwordStrength(value: string): Strength {
  if (!value) {
    return 'vide';
  }
  const lower = value.toLowerCase();
  if (value.length < 8 || COMMON.some((word) => lower.includes(word))) {
    return 'faible';
  }
  const score =
    passwordChecks(value).filter((check) => !check.required && check.ok).length +
    (value.length >= 12 ? 1 : 0);
  return score >= 3 ? 'robuste' : score >= 1 ? 'moyen' : 'faible';
}

const LEVEL: Record<Strength, number> = { vide: 0, faible: 1, moyen: 2, robuste: 3 };

/**
 * Amélioration 31 : règles du mot de passe cochées pendant la saisie et jauge de robustesse.
 * Annoncée poliment aux lecteurs d'écran ; seule la longueur bloque l'envoi.
 */
@Component({
  selector: 'app-password-strength',
  imports: [MatIconModule],
  template: `
    <div class="strength" data-testid="password-strength">
      <div class="meter" aria-hidden="true">
        @for (bar of [1, 2, 3]; track bar) {
          <span [class.on]="level() >= bar" [attr.data-level]="strength()"></span>
        }
      </div>
      <p class="verdict" aria-live="polite" data-testid="password-verdict">
        @switch (strength()) {
          @case ('vide') {
            Choisissez un mot de passe que vous n'utilisez pas ailleurs.
          }
          @case ('faible') {
            Mot de passe faible.
          }
          @case ('moyen') {
            Mot de passe moyen : ajoutez de la variété pour le renforcer.
          }
          @case ('robuste') {
            Mot de passe robuste.
          }
        }
      </p>
      <ul class="rules" aria-label="Règles du mot de passe">
        @for (check of checks(); track check.label) {
          <li [class.ok]="check.ok" data-testid="password-rule">
            <mat-icon aria-hidden="true">{{
              check.ok ? 'check_circle' : 'radio_button_unchecked'
            }}</mat-icon>
            <span>{{ check.label }}{{ check.required ? '' : ' (conseillé)' }}</span>
            <span class="visually-hidden">{{ check.ok ? ' : respecté' : ' : pas encore' }}</span>
          </li>
        }
      </ul>
    </div>
  `,
  styles: `
    .strength {
      margin: 4px 0 12px;
      font: var(--mat-sys-body-small);
    }
    .meter {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 4px;
      span {
        height: 4px;
        border-radius: 2px;
        background: var(--mat-sys-outline-variant);
      }
      span.on[data-level='faible'] {
        background: var(--mat-sys-error);
      }
      span.on[data-level='moyen'] {
        background: var(--app-warning);
      }
      span.on[data-level='robuste'] {
        background: var(--app-success);
      }
    }
    .verdict {
      margin: 6px 0 4px;
    }
    .rules {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 2px;
      li {
        display: flex;
        align-items: center;
        gap: 6px;
        color: var(--mat-sys-on-surface-variant);
      }
      li.ok {
        color: var(--mat-sys-on-surface);
      }
      li.ok mat-icon {
        color: var(--app-success);
      }
      mat-icon {
        font-size: 18px;
        width: 18px;
        height: 18px;
      }
    }
  `,
})
export class PasswordStrength {
  readonly value = input<string | null | undefined>('');

  protected readonly checks = computed(() => passwordChecks(this.value() ?? ''));
  protected readonly strength = computed(() => passwordStrength(this.value() ?? ''));
  protected readonly level = computed(() => LEVEL[this.strength()]);
}
