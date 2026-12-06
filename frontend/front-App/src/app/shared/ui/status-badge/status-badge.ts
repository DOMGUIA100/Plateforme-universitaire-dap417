import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

export type StatusTone = 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface StatusStyle {
  label: string;
  tone: StatusTone;
  icon: string;
}

/**
 * Libellés et tons des énumérations du contrat d'API.
 * Le texte est toujours affiché : la couleur ne porte jamais seule l'information (WCAG 1.4.1).
 */
const STATUS_STYLES: Record<string, StatusStyle> = {
  // Demande d'inscription (EnrollmentStatus)
  SOUMIS: { label: 'Soumis', tone: 'info', icon: 'send' },
  EN_COURS_VERIFICATION: { label: 'En vérification', tone: 'info', icon: 'manage_search' },
  INCOMPLET: { label: 'Incomplet', tone: 'warning', icon: 'warning' },
  A_VERIFIER: { label: 'Validation suspendue', tone: 'warning', icon: 'pause_circle' },
  VALIDE: { label: 'Validé', tone: 'success', icon: 'check_circle' },
  REJETE: { label: 'Rejeté', tone: 'danger', icon: 'cancel' },
  // Paiement (PaymentStatus) et pièce (ComplianceStatus)
  EN_ATTENTE: { label: 'En attente', tone: 'neutral', icon: 'schedule' },
  CONFIRME: { label: 'Confirmé', tone: 'success', icon: 'check_circle' },
  ECHOUE: { label: 'Échoué', tone: 'danger', icon: 'cancel' },
  ANNULE: { label: 'Annulé', tone: 'neutral', icon: 'block' },
  CONFORME: { label: 'Conforme', tone: 'success', icon: 'check_circle' },
  NON_CONFORME: { label: 'Non conforme', tone: 'danger', icon: 'cancel' },
  // Résultat (ResultStatus)
  BROUILLON: { label: 'Brouillon', tone: 'neutral', icon: 'edit_note' },
  // Santé des services
  UP: { label: 'Disponible', tone: 'success', icon: 'check_circle' },
  DOWN: { label: 'Indisponible', tone: 'danger', icon: 'cancel' },
  UNKNOWN: { label: 'Inconnu', tone: 'neutral', icon: 'help' },
};

/** Libellés propres à un domaine, quand une même valeur change de sens. */
const DOMAIN_OVERRIDES: Record<string, Record<string, Partial<StatusStyle>>> = {
  result: { VALIDE: { label: 'Publié', icon: 'publish' } },
};

export function statusStyle(status: string, domain?: string): StatusStyle {
  const base = STATUS_STYLES[status] ?? {
    label: humanize(status),
    tone: 'neutral' as const,
    icon: 'info',
  };
  const override = domain ? DOMAIN_OVERRIDES[domain]?.[status] : undefined;
  return { ...base, ...override };
}

function humanize(value: string): string {
  const text = value.replaceAll('_', ' ').toLowerCase();
  return text.charAt(0).toUpperCase() + text.slice(1);
}

@Component({
  selector: 'app-status-badge',
  imports: [MatIconModule],
  template: `
    <mat-icon aria-hidden="true">{{ style().icon }}</mat-icon>
    <span>{{ style().label }}</span>
  `,
  host: {
    '[class]': '"badge tone-" + style().tone',
    '[attr.data-status]': 'status()',
  },
  styles: `
    :host {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 2px 10px 2px 6px;
      border-radius: 999px;
      font: var(--mat-sys-label-large);
      white-space: nowrap;
      vertical-align: middle;
    }
    mat-icon {
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
    :host(.tone-success) {
      background: var(--app-success-container);
      color: var(--app-on-success-container);
    }
    :host(.tone-warning) {
      background: var(--app-warning-container);
      color: var(--app-on-warning-container);
    }
    :host(.tone-danger) {
      background: var(--mat-sys-error-container);
      color: var(--mat-sys-on-error-container);
    }
    :host(.tone-info) {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
    }
    :host(.tone-neutral) {
      background: var(--mat-sys-surface-container-highest);
      color: var(--mat-sys-on-surface-variant);
    }
  `,
})
export class StatusBadge {
  /** Valeur d'une énumération du contrat, par exemple `EN_COURS_VERIFICATION`. */
  readonly status = input.required<string>();
  /** Domaine facultatif pour les libellés spécifiques (`result` : VALIDE → « Publié »). */
  readonly domain = input<string>();

  protected readonly style = computed(() => statusStyle(this.status(), this.domain()));
}
