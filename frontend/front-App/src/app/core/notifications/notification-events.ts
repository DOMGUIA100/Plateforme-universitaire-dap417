import type { Schemas } from '../api/api-models';

export type Notification = Schemas['Notification'];
export type NotificationEventType = Schemas['NotificationEventType'];

interface EventStyle {
  icon: string;
  /** Page où l'étudiant peut agir ou voir le détail. */
  link: string;
  linkLabel: string;
}

/** Une entrée par type d'événement du contrat : le compilateur signale tout oubli. */
const EVENT_STYLES: Record<NotificationEventType, EventStyle> = {
  ENROLLMENT_SUBMITTED: { icon: 'send', link: '/etudiant/dossier', linkLabel: 'Voir mon dossier' },
  ENROLLMENT_INCOMPLETE: {
    icon: 'warning',
    link: '/etudiant/dossier',
    linkLabel: 'Corriger mon dossier',
  },
  ENROLLMENT_IN_REVIEW: {
    icon: 'manage_search',
    link: '/etudiant/dossier',
    linkLabel: 'Voir mon dossier',
  },
  ENROLLMENT_VALIDATED: {
    icon: 'verified',
    link: '/etudiant/attestation',
    linkLabel: 'Imprimer mon attestation',
  },
  ENROLLMENT_REJECTED: { icon: 'cancel', link: '/etudiant/dossier', linkLabel: 'Voir le motif' },
  ENROLLMENT_MESSAGE: { icon: 'chat', link: '/etudiant/dossier', linkLabel: 'Lire le message' },
  DOCUMENT_REVIEWED: {
    icon: 'description',
    link: '/etudiant/pieces',
    linkLabel: 'Voir mes pièces',
  },
  PAYMENT_CONFIRMED: { icon: 'paid', link: '/etudiant/paiements', linkLabel: 'Voir mes paiements' },
  PAYMENT_FAILED: {
    icon: 'money_off',
    link: '/etudiant/paiements',
    linkLabel: 'Réessayer le paiement',
  },
  RESULTS_PUBLISHED: {
    icon: 'school',
    link: '/etudiant/resultats',
    linkLabel: 'Voir mes résultats',
  },
  FINANCIAL_ALERT: { icon: 'report', link: '/etudiant/paiements', linkLabel: 'Voir mes paiements' },
  ENROLLMENT_REMINDER: {
    icon: 'alarm',
    link: '/etudiant/dossier',
    linkLabel: 'Compléter mon dossier',
  },
  AGENT_DIGEST: {
    icon: 'inbox',
    link: '/agent/inscriptions',
    linkLabel: 'Ouvrir la file des demandes',
  },
};

/** Amélioration 23 : libellé d'un type d'événement (page « Mes préférences »). */
const EVENT_LABELS: Record<NotificationEventType, string> = {
  ENROLLMENT_SUBMITTED: 'Demande envoyée',
  ENROLLMENT_INCOMPLETE: 'Dossier incomplet : pièce à remplacer',
  ENROLLMENT_IN_REVIEW: "Dossier pris en charge par l'agent",
  ENROLLMENT_VALIDATED: 'Inscription validée',
  ENROLLMENT_REJECTED: 'Inscription rejetée',
  ENROLLMENT_MESSAGE: 'Message du service des inscriptions',
  ENROLLMENT_REMINDER: 'Rappels : dossier incomplet, clôture des inscriptions',
  DOCUMENT_REVIEWED: 'Pièce vérifiée (conforme ou à remplacer)',
  PAYMENT_CONFIRMED: 'Paiement confirmé',
  PAYMENT_FAILED: 'Paiement refusé',
  RESULTS_PUBLISHED: 'Résultats publiés',
  FINANCIAL_ALERT: 'Alerte financière',
  AGENT_DIGEST: 'Récapitulatif des demandes en attente',
};

export function eventLabel(type: NotificationEventType): string {
  return EVENT_LABELS[type] ?? type;
}

export function eventStyle(type: NotificationEventType): EventStyle {
  return EVENT_STYLES[type] ?? { icon: 'notifications', link: '/etudiant', linkLabel: 'Ouvrir' };
}

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * 24 * 3600],
  ['month', 30 * 24 * 3600],
  ['week', 7 * 24 * 3600],
  ['day', 24 * 3600],
  ['hour', 3600],
  ['minute', 60],
];

const RELATIVE = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });

/** « il y a 2 heures », « hier »… ; « à l'instant » sous une minute. */
export function relativeTime(iso: string, now: number = Date.now()): string {
  const seconds = Math.round((new Date(iso).getTime() - now) / 1000);
  for (const [unit, size] of UNITS) {
    if (Math.abs(seconds) >= size) {
      return RELATIVE.format(Math.trunc(seconds / size), unit);
    }
  }
  return "à l'instant";
}
