import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import type { EnrollmentStatus } from '../../../core/api/api-models';

export type { EnrollmentStatus };

export type StepState = 'done' | 'current' | 'attention' | 'success' | 'failure' | 'upcoming';

export interface TimelineStep {
  label: string;
  state: StepState;
}

export interface TimelineModel {
  steps: TimelineStep[];
  /** Phrase « Étape actuelle : … » de la maquette (cahier §11.3). */
  summary: string;
  /** Ce qui va se passer ensuite, ou ce que l'étudiant doit faire. */
  next: string;
  /** Vrai si l'étudiant doit agir (le texte « next » commence alors par « À faire »). */
  actionRequired: boolean;
}

/** Délai annoncé à l'étudiant pour la prise en charge (à ajuster selon le service). */
export const REVIEW_DELAY = '3 jours ouvrés';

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
        next: `Un agent prendra votre dossier en charge, en général sous ${REVIEW_DELAY}. Rien à faire pour l'instant : vous recevrez une notification à chaque étape.`,
        actionRequired: false,
      };
    case 'INCOMPLET':
      return {
        steps: [step('Soumis', 'done'), step('Dossier incomplet', 'attention'), step('Décision', 'upcoming')],
        summary: 'Une pièce est manquante ou non conforme : complétez votre dossier.',
        next: 'Remplacez les pièces signalées dans « Mon dossier », puis soumettez à nouveau votre dossier.',
        actionRequired: true,
      };
    case 'EN_COURS_VERIFICATION':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'current'), step('Décision', 'upcoming')],
        summary: "Vérification de votre dossier par l'agent des inscriptions.",
        next: "L'agent vérifie vos pièces et votre paiement. Rien à faire pour l'instant : la décision vous sera notifiée.",
        actionRequired: false,
      };
    case 'A_VERIFIER':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'attention'), step('Décision', 'upcoming')],
        summary: 'Validation suspendue : la confirmation du paiement est en attente.',
        next: "Dès que votre paiement sera confirmé, l'agent rendra sa décision. Si vous avez payé à la caisse, gardez votre reçu.",
        actionRequired: false,
      };
    case 'VALIDE':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'done'), step('Validé', 'success')],
        summary: 'Votre inscription est validée.',
        next: "Imprimez votre attestation d'inscription depuis le tableau de bord et conservez votre matricule.",
        actionRequired: false,
      };
    case 'REJETE':
      return {
        steps: [step('Soumis', 'done'), step('Vérification', 'done'), step('Rejeté', 'failure')],
        summary: 'Votre demande a été rejetée. Le motif est indiqué ci-dessous.',
        next: 'Lisez le motif ci-dessous. Pour toute question, contactez le service des inscriptions en donnant votre matricule.',
        actionRequired: false,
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
    <p class="next" [class.todo]="model().actionRequired" data-testid="timeline-next">
      <strong>{{ model().actionRequired ? 'À faire :' : 'Et ensuite ?' }}</strong> {{ model().next }}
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
