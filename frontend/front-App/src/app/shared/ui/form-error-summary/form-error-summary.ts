import {
  Component,
  DestroyRef,
  ElementRef,
  OnInit,
  computed,
  inject,
  input,
  signal,
} from '@angular/core';
import { FormGroup } from '@angular/forms';
import { MatIconModule } from '@angular/material/icon';

/**
 * Résumé des erreurs en tête de formulaire (WCAG 3.3.1) : après un envoi refusé, la liste des champs
 * à corriger, chacun étant un lien qui place le curseur dans le champ. Disparaît dès que tout est corrigé.
 * Les messages sont ceux affichés sous les champs (même fonction), pour ne jamais dire deux choses différentes.
 */
@Component({
  selector: 'app-form-error-summary',
  imports: [MatIconModule],
  template: `
    @if (shown() && items().length > 0) {
      <div class="summary" role="alert" data-testid="form-error-summary">
        <p class="heading">
          <mat-icon aria-hidden="true">error</mat-icon>
          <strong>
            {{
              items().length === 1
                ? 'Une information est à corriger'
                : items().length + ' informations sont à corriger'
            }}
            avant l'envoi :
          </strong>
        </p>
        <ul>
          @for (item of items(); track item.name) {
            <li>
              <a href="#" (click)="focus($event, item.name)" data-testid="form-error-link">
                {{ item.label }} : {{ item.message }}
              </a>
            </li>
          }
        </ul>
      </div>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .summary {
      margin: 0 0 16px;
      padding: 12px 16px;
      border-left: 4px solid var(--mat-sys-error);
      border-radius: 8px;
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    .heading {
      display: flex;
      align-items: center;
      gap: 8px;
      margin: 0 0 4px;
    }
    ul {
      margin: 0;
      padding-left: 28px;
    }
    a {
      color: inherit;
      text-decoration: underline;
    }
  `,
})
export class FormErrorSummary implements OnInit {
  readonly form = input.required<FormGroup>();
  /** Libellé de chaque champ, dans l'ordre d'affichage. Les champs absents ne sont pas résumés. */
  readonly labels = input.required<Record<string, string>>();
  /** Message d'erreur d'un champ (le même que sous le champ). */
  readonly messageOf = input.required<(name: string) => string>();

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  protected readonly shown = signal(false);
  /** Les formulaires réactifs ne sont pas des signaux : chaque changement relance le calcul. */
  private readonly version = signal(0);

  private readonly destroyRef = inject(DestroyRef);

  ngOnInit(): void {
    const subscription = this.form().events.subscribe(() => this.version.update((v) => v + 1));
    this.destroyRef.onDestroy(() => subscription.unsubscribe());
  }

  protected readonly items = computed(() => {
    this.version();
    const form = this.form();
    const message = this.messageOf();
    return Object.entries(this.labels())
      .filter(([name]) => form.get(name)?.invalid)
      .map(([name, label]) => ({ name, label, message: message(name) }));
  });

  /** À appeler quand un envoi est refusé parce que le formulaire est invalide. */
  show(): void {
    this.version.update((v) => v + 1);
    this.shown.set(true);
  }

  hide(): void {
    this.shown.set(false);
  }

  protected focus(event: Event, name: string): void {
    event.preventDefault();
    const form = this.host.nativeElement.closest('form') ?? this.host.nativeElement.parentElement;
    const field = form?.querySelector<HTMLElement>(`[formControlName="${name}"], [name="${name}"]`);
    field?.focus();
    field?.scrollIntoView?.({ block: 'center' });
  }
}
