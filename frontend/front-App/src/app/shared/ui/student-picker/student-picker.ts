import { httpResource } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  Injectable,
  computed,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { ControlValueAccessor, NgControl } from '@angular/forms';
import { ErrorStateMatcher } from '@angular/material/core';
import {
  MatAutocompleteModule,
  MatAutocompleteSelectedEvent,
} from '@angular/material/autocomplete';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';

import type { Schemas } from '../../../core/api/api-models';
import { toUserError } from '../../../core/errors/user-error';

export type StudentSummary = Schemas['StudentSummary'];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const SEARCH_DELAY_MS = 300;

/** Libellés déjà vus (« Amina MANGA · ETU-… ») : un étudiant choisi garde son nom d'un champ à l'autre. */
@Injectable({ providedIn: 'root' })
export class StudentLabels {
  private readonly labels = new Map<string, string>();
  set(student: StudentSummary): string {
    const label = `${student.fullName} · ${student.matricule}`;
    this.labels.set(student.userId.toLowerCase(), label);
    return label;
  }
  get(userId: string): string | undefined {
    return this.labels.get(userId.toLowerCase());
  }
}

/**
 * Choix d'un étudiant par son nom, son prénom ou son matricule (amélioration : plus d'identifiant technique
 * à recopier). La valeur du champ de formulaire reste l'identifiant ; un identifiant collé est aussi accepté.
 */
@Component({
  selector: 'app-student-picker',
  imports: [MatFormFieldModule, MatInputModule, MatAutocompleteModule, MatIconModule],
  host: { tabindex: '-1', '(focus)': 'focusInput()' },
  template: `
    <mat-form-field appearance="outline" subscriptSizing="dynamic" class="field">
      <mat-label>{{ label() }}</mat-label>
      <mat-icon matPrefix aria-hidden="true">person_search</mat-icon>
      <input
        #input
        matInput
        type="search"
        [value]="text()"
        (input)="onInput(input.value)"
        (blur)="onTouched()"
        [matAutocomplete]="auto"
        [errorStateMatcher]="matcher"
        [disabled]="disabled()"
        autocomplete="off"
        spellcheck="false"
        [attr.name]="name()"
        [attr.data-testid]="testId()"
      />
      <mat-autocomplete #auto="matAutocomplete" (optionSelected)="onSelect($event)">
        @for (student of options(); track student.userId) {
          <mat-option [value]="student" data-testid="student-option">
            <strong>{{ student.fullName }}</strong>
            <span class="muted"> · {{ student.matricule }}</span>
          </mat-option>
        }
        @if (status(); as message) {
          <mat-option disabled class="status" data-testid="student-search-status">{{
            message
          }}</mat-option>
        }
      </mat-autocomplete>
      <mat-hint data-testid="student-picker-hint">{{ hint() }}</mat-hint>
      <mat-error>{{ errorText() }}</mat-error>
    </mat-form-field>
  `,
  styles: `
    :host {
      display: block;
      outline: none;
    }
    .field {
      width: 100%;
    }
    .muted {
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class StudentPicker implements ControlValueAccessor {
  readonly label = input('Étudiant (nom, matricule ou identifiant)');
  readonly name = input<string | null>(null);
  readonly testId = input('student-picker');
  /** Message d'erreur quand le champ est requis et vide (ou invalide) après un envoi. */
  readonly errorText = input(
    'Choisissez un étudiant dans la liste : tapez son nom ou son matricule.',
  );

  private readonly labels = inject(StudentLabels);
  private readonly ngControl = inject(NgControl, { self: true, optional: true });
  private readonly inputRef = viewChild.required<ElementRef<HTMLInputElement>>('input');

  protected readonly text = signal('');
  private readonly query = signal('');
  protected readonly disabled = signal(false);
  /** Identifiant retenu (choisi dans la liste ou collé). */
  private readonly selected = signal('');

  private onChange: (value: string) => void = () => undefined;
  protected onTouched: () => void = () => undefined;
  private timer: ReturnType<typeof setTimeout> | undefined;

  protected readonly results = httpResource<StudentSummary[]>(() => {
    const q = this.query();
    return q.length >= 2 && !UUID.test(q)
      ? { url: '/api/students/search', params: { q } }
      : undefined;
  });

  protected readonly options = computed(() =>
    this.results.hasValue() && this.query() === this.text().trim() ? this.results.value() : [],
  );

  /** Ce que la liste dit quand elle n'a pas d'étudiant à proposer. */
  protected readonly status = computed(() => {
    const text = this.text().trim();
    if (this.selected() || UUID.test(text)) return null;
    if (text.length === 1) return 'Tapez au moins 2 caractères du nom ou du matricule.';
    if (text.length < 2) return null;
    if (this.results.isLoading() || this.query() !== text) return 'Recherche…';
    if (this.results.error()) {
      const error = toUserError(this.results.error());
      return `${error.title} : ${error.message}`;
    }
    if (this.results.hasValue() && this.results.value().length === 0) {
      return "Aucun étudiant ne correspond. Vérifiez l'orthographe ou le matricule (l'étudiant doit avoir créé son profil).";
    }
    return null;
  });

  protected readonly hint = computed(() => {
    const id = this.selected();
    if (id) {
      return this.labels.get(id)
        ? `Étudiant choisi : ${this.labels.get(id)}`
        : "Identifiant saisi : l'étudiant sera vérifié à l'enregistrement.";
    }
    return 'Exemples : MANGA, Amina, ETU-2026-AB12C345.';
  });

  protected readonly matcher: ErrorStateMatcher = {
    isErrorState: () => !!this.ngControl?.invalid && !!this.ngControl?.touched,
  };

  constructor() {
    if (this.ngControl) {
      this.ngControl.valueAccessor = this;
    }
    inject(DestroyRef).onDestroy(() => clearTimeout(this.timer));
  }

  protected onInput(value: string): void {
    this.text.set(value);
    const trimmed = value.trim();
    clearTimeout(this.timer);
    if (UUID.test(trimmed)) {
      this.pick(trimmed.toLowerCase());
      return;
    }
    // Le texte ne correspond plus à l'étudiant choisi : le choix est annulé.
    if (this.selected()) {
      this.pick('');
    }
    this.timer = setTimeout(() => this.query.set(trimmed), SEARCH_DELAY_MS);
  }

  protected onSelect(event: MatAutocompleteSelectedEvent): void {
    const student = event.option.value as StudentSummary;
    this.text.set(this.labels.set(student));
    this.pick(student.userId);
  }

  private pick(userId: string): void {
    this.selected.set(userId);
    this.onChange(userId);
  }

  protected focusInput(): void {
    this.inputRef().nativeElement.focus();
  }

  writeValue(value: string | null): void {
    const id = (value ?? '').trim();
    this.selected.set(UUID.test(id) ? id : '');
    if (!id) {
      this.text.set('');
    } else if (id !== this.text().trim()) {
      this.text.set(this.labels.get(id) ?? id);
    }
  }

  registerOnChange(fn: (value: string) => void): void {
    this.onChange = fn;
  }

  registerOnTouched(fn: () => void): void {
    this.onTouched = fn;
  }

  setDisabledState(disabled: boolean): void {
    this.disabled.set(disabled);
  }
}
