import { HttpErrorResponse } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

import { Problem, isProblem } from '../api/api-models';
import { ERROR_GUIDE, SERVER_ACTION, STATUS_ACTIONS, alreadyGuides } from './error-guide';

/** Erreur prête à afficher : jamais de détail technique (cahier §10, exigence N4). */
export interface UserError {
  title: string;
  message: string;
  /** Vrai si « Réessayer » a une chance d'aboutir (panne, délai, réseau). */
  retryable: boolean;
  status: number | null;
  /** Code stable du contrat (`Problem.title`), pour adapter un écran à un cas précis. */
  code: string | null;
  /** Référence à communiquer au support : retrouve la requête dans les journaux (N3). */
  correlationId: string | null;
  /** Erreurs par champ, pour les formulaires (422). */
  fieldErrors: Problem['errors'];
  /** 429 : secondes à attendre avant un nouvel essai (en-tête Retry-After), sinon null. */
  retryAfter: number | null;
  /** « Que faire ? » : la prochaine action concrète, ou null si le message le dit déjà. */
  action: string | null;
}

/** Retry-After en secondes (la Gateway n'envoie pas de date) ; plafonné à une heure. */
export function parseRetryAfter(value: string | null | undefined): number | null {
  if (!value || !/^\d+$/.test(value.trim())) {
    return null;
  }
  const seconds = Number(value.trim());
  return seconds > 0 ? Math.min(seconds, 3600) : null;
}

export const UNAVAILABLE_MESSAGE =
  "Service momentanément indisponible, votre dossier n'a pas été modifié.";

const DEFAULTS: Record<number, { title: string; message: string; retryable: boolean }> = {
  0: {
    title: 'Connexion impossible',
    message: 'Le serveur ne répond pas. Vérifiez votre connexion internet puis réessayez.',
    retryable: true,
  },
  400: {
    title: 'Demande invalide',
    message: 'Certaines informations envoyées sont invalides.',
    retryable: false,
  },
  401: {
    title: 'Session expirée',
    message: 'Votre session a expiré. Veuillez vous reconnecter.',
    retryable: false,
  },
  403: {
    title: 'Accès refusé',
    message: "Vous n'avez pas accès à ces informations.",
    retryable: false,
  },
  404: {
    title: 'Introuvable',
    message: "Les informations demandées n'existent pas ou ont été supprimées.",
    retryable: false,
  },
  409: {
    title: 'Action impossible',
    message: "Cette action n'est plus possible dans l'état actuel du dossier.",
    retryable: false,
  },
  413: {
    title: 'Fichier trop volumineux',
    message: 'Le fichier dépasse la taille maximale de 5 Mo.',
    retryable: false,
  },
  415: {
    title: 'Type de fichier refusé',
    message: 'Seuls les fichiers PDF, JPEG et PNG sont acceptés.',
    retryable: false,
  },
  422: {
    title: 'Informations à corriger',
    message: 'Certaines informations ne respectent pas les règles attendues.',
    retryable: false,
  },
  429: {
    title: 'Trop de demandes',
    message:
      'Vous avez envoyé trop de demandes en peu de temps. Patientez un instant puis réessayez.',
    retryable: true,
  },
  503: { title: 'Service indisponible', message: UNAVAILABLE_MESSAGE, retryable: true },
  504: {
    title: 'Délai dépassé',
    message:
      "Le service met trop de temps à répondre. Votre dossier n'a pas été modifié : réessayez.",
    retryable: true,
  },
};

const SERVER_ERROR = {
  title: 'Erreur inattendue',
  message: 'Une erreur est survenue de notre côté. Réessayez dans quelques instants.',
  retryable: true,
};

/**
 * Traduit n'importe quelle erreur (HTTP ou non) en message lisible.
 * Le `detail` du contrat est affiché pour les erreurs 4xx et 503, qui sont des cas prévus
 * et rédigés en français par les services. Pour les autres 5xx, seul un message générique
 * est montré : un `detail` inattendu pourrait contenir une information technique.
 */
export function toUserError(error: unknown): UserError {
  if (error instanceof TimeoutError) {
    // Délai côté navigateur (intercepteur) : même message que le 504 de la Gateway.
    return {
      ...DEFAULTS[504],
      status: null,
      code: null,
      correlationId: null,
      fieldErrors: [],
      retryAfter: null,
      // Le message par défaut dit déjà quoi faire (« réessayez ») : pas de conseil répété.
      action: null,
    };
  }
  if (!(error instanceof HttpErrorResponse)) {
    return {
      ...SERVER_ERROR,
      status: null,
      code: null,
      correlationId: null,
      fieldErrors: [],
      retryAfter: null,
      // Le message par défaut dit déjà quoi faire (« réessayez ») : pas de conseil répété.
      action: null,
    };
  }

  const status = error.status;
  const problem = isProblem(error.error) ? error.error : null;
  const base = DEFAULTS[status] ?? (status >= 500 ? SERVER_ERROR : DEFAULTS[400]);
  const trustDetail = status === 503 || (status >= 400 && status < 500);
  const detail = problem?.detail?.trim();
  const code = problem?.title ?? null;
  const guide = code ? ERROR_GUIDE[code] : undefined;
  const message = trustDetail && detail ? detail : base.message;
  // Conseil propre au code (toujours utile) ; sinon conseil du statut, sauf si le message le donne déjà.
  const fallback = STATUS_ACTIONS[status] ?? (status >= 500 ? SERVER_ACTION : null);
  const action = guide?.action ?? (fallback && !alreadyGuides(message) ? fallback : null);

  return {
    title: guide?.title ?? base.title,
    message,
    retryable: base.retryable,
    status,
    code,
    correlationId: problem?.correlationId ?? error.headers?.get('X-Correlation-Id') ?? null,
    fieldErrors: Array.isArray(problem?.errors) ? problem.errors : [],
    retryAfter: status === 429 ? parseRetryAfter(error.headers?.get('Retry-After')) : null,
    action,
  };
}
