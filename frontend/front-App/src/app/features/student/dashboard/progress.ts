import { DOCUMENT_TYPES, StudentDocument, latestByType } from '../../../shared/domain/documents';
import type { Enrollment, Payment } from './next-action';

export type ProgressState = 'done' | 'current' | 'todo';

export interface ProgressStep {
  label: string;
  link: string;
  state: ProgressState;
  /** Précision courte (« 3 / 4 déposées, 1 refusée »). */
  detail?: string;
}

export interface ProgressInput {
  /** Profil créé ? `null` tant que la réponse n'est pas arrivée. */
  hasProfile: boolean | null;
  /** Pièces de l'étudiant (`[]` sans profil), `null` si inconnues. */
  documents: StudentDocument[] | null;
  /** Demande la plus récente, `undefined` tant qu'elle n'est pas chargée. */
  enrollment: Enrollment | null | undefined;
  /** Paiements, `null` si le service ne répond pas. */
  payments: Payment[] | null;
}

/**
 * Parcours de l'étudiant en 5 étapes, pour la liste « Vos étapes » du tableau de bord.
 * L'étape en cours est la première qui n'est pas terminée. `null` tant que les données de base manquent.
 */
export function progressSteps(input: ProgressInput): ProgressStep[] | null {
  if (input.hasProfile === null || input.documents === null || input.enrollment === undefined) {
    return null;
  }
  const latest = latestByType(input.documents);
  const deposited = DOCUMENT_TYPES.filter((type) => latest.has(type)).length;
  const refused = [...latest.values()].filter((d) => d.complianceStatus === 'NON_CONFORME').length;
  const enrollment = input.enrollment && input.enrollment.status !== 'REJETE' ? input.enrollment : null;
  const paid =
    enrollment !== null &&
    (input.payments ?? []).some((p) => p.enrollmentId === enrollment.id && p.status === 'CONFIRME');

  const raw: { label: string; link: string; done: boolean; detail?: string }[] = [
    { label: 'Créer mon profil', link: '/etudiant/profil', done: input.hasProfile },
    {
      label: 'Déposer mes 4 pièces',
      link: refused > 0 && enrollment ? '/etudiant/dossier' : '/etudiant/pieces',
      done: deposited === DOCUMENT_TYPES.length && refused === 0,
      detail: `${deposited} / ${DOCUMENT_TYPES.length} déposées${refused > 0 ? `, ${refused} refusée${refused > 1 ? 's' : ''}` : ''}`,
    },
    { label: "Faire ma demande d'inscription", link: '/etudiant/inscription', done: enrollment !== null },
    {
      label: "Payer les frais d'inscription",
      link: '/etudiant/paiements',
      done: paid,
      detail: input.payments === null ? 'information momentanément indisponible' : undefined,
    },
    { label: 'Inscription validée', link: '/etudiant/dossier', done: enrollment?.status === 'VALIDE' },
  ];

  let currentFound = false;
  return raw.map(({ done, ...step }) => {
    let state: ProgressState = 'todo';
    if (done) {
      state = 'done';
    } else if (!currentFound) {
      state = 'current';
      currentFound = true;
    }
    return { ...step, state };
  });
}
