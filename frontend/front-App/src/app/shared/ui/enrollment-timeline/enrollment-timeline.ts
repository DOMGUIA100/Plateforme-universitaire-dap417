import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/** États d'une demande d'inscription (schéma `EnrollmentStatus`). */
export type EnrollmentStatus =
  | 'SOUMIS'
  | 'EN_COURS_VERIFICATION'
  | 'INCOMPLET'
  | 'A_VERIFIER'
  | 'VALIDE'
  | 'REJETE';

export type StepState = 'done' | 'current' | 'attention' | 'success' | 'failure' | 'upcoming';

export interface TimelineStep {
  label: string;
  state: StepState;
}

export interface TimelineModel {
  steps: TimelineStep[];
  /** Phrase « Étape actuelle : … » de la maquette (cahier §11.3). */
  summary: string;
}

const STATE_TEXT: Record<StepState, string> = {
  done: 'terminée',
  current: 'en cours',
  attention: 'action requise',
  success: 'terminée',
  failure: 'terminée',
  upcoming: 'à venir',
};

const STATE_ICON: Record<StepState, string> = {
  done: 'check',
  current: 'more_horiz',
  attention: 'priority_high',
  success: 'check',
  failure: 'close',
  upcoming: '',
};

/** Machine à états du dossier (cahier §6, figure 2) traduite en 3 étapes lisibles. */
export function timelineFor(status: EnrollmentStatus): TimelineModel {
  switch (status) {
    case 'SOUMIS':
      return {
        steps: [step('Soumis', 'current'), step('Vérification', 'upcoming'), step('Décision', 'upcoming')],
        summary: "Demande reçue, en attente de prise en charge par l'agent des inscriptions.",
      };
    case 'INCOMPLET':
      return {
        steps: [step('Soumis', 'done'), step('Dossier incomplet', 'attention'), step('Décision', 'upcoming')],
        summary: 'Une pièce est manquante ou non conforme : complétez votre dossier.',
      };
    case 'EN_COURS_VERIFICATION':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'current'), step('Décision', 'upcoming')],
        summary: "Vérification de votre dossier par l'agent des inscriptions.",
      };
    case 'A_VERIFIER':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'attention'), step('Décision', 'upcoming')],
        summary: 'Validation suspendue : la confirmation du paiement est en attente.',
      };
    case 'VALIDE':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'done'), step('Validé', 'success')],
        summary: 'Votre inscription est validée.',
      };
    case 'REJETE':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'done'), step('Rejeté', 'failure')],
        summary: 'Votre demande a été rejetée. Le motif est indiqué ci-dessous.',
      };
  }
}

function step(label: string, state: StepState): TimelineStep {
  return { label, state };
}

/**
 * Chronologie du dossier : horizontale sur ordinateur, verticale sur téléphone.
 * Liste ordonnée, étape courante marquée `aria-current="step"`, état lu par les lecteurs d'écran.
 */
@Component({
  selector: 'app-enrollment-timeline',
  imports: [MatIconModule],
  template: `
    <ol class="steps" aria-label="Progression du dossier">
      @for (item of model().steps; track $index) {
        <li
          class="step"
          [class]="'state-' + item.state"
          [attr.aria-current]="isCurrent(item) ? 'step' : null"
        >
          <span class="marker" aria-hidden="true">
            @if (icon(item); as name) {
              <mat-icon>{{ name }}</mat-icon>
            } @else {
              {{ $index + 1 }}
            }
          </span>
          <span class="label">
            {{ item.label }}
            <span class="visually-hidden">({{ stateText(item) }})</span>
          </span>
        </li>
      }
    </ol>
    <p class="summary" data-testid="timeline-summary">
      <strong>Étape actuelle :</strong> {{ model().summary }}
    </p>
  `,
  styleUrl: './enrollment-timeline.scss',
})
export class EnrollmentTimeline {
  readonly status = input.required<EnrollmentStatus>();

  protected readonly model = computed(() => timelineFor(this.status()));

  protected isCurrent(item: TimelineStep): boolean {
    return item.state === 'current' || item.state === 'attention';
  }

  protected stateText(item: TimelineStep): string {
    return STATE_TEXT[item.state];
  }

  protected icon(item: TimelineStep): string {
    return STATE_ICON[item.state];
  }
}
