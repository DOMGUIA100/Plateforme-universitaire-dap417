import type { EnrollmentStatus, Schemas } from '../../core/api/api-models';

/** Demandes d'inscription et profil étudiant (contrat : Enrollment, EnrollmentHistory, Formation, Student). */
export type Enrollment = Schemas['Enrollment'];
export type EnrollmentHistory = Schemas['EnrollmentHistory'];
export type EnrollmentType = Schemas['EnrollmentType'];
export type Formation = Schemas['Formation'];
export type Student = Schemas['Student'];

export const ENROLLMENT_TYPE_LABELS: Record<EnrollmentType, string> = {
  INSCRIPTION: 'Inscription',
  REINSCRIPTION: 'Réinscription',
};

/** Statuts proposés dans le filtre de la file des demandes, dans l'ordre du cycle de vie. */
export const ENROLLMENT_STATUSES: readonly EnrollmentStatus[] = [
  'SOUMIS',
  'EN_COURS_VERIFICATION',
  'INCOMPLET',
  'A_VERIFIER',
  'VALIDE',
  'REJETE',
];

/** Une demande validée ou rejetée ne change plus (scénario 6). */
export function isFinal(status: EnrollmentStatus): boolean {
  return status === 'VALIDE' || status === 'REJETE';
}

/**
 * Nom court d'un agent pour la file : « Paul NDONGO » → « Paul N. ».
 * Une adresse e-mail (repli quand le jeton n'a pas de nom) garde sa partie locale.
 */
export function shortName(name: string | null | undefined): string {
  const value = (name ?? '').trim();
  if (!value) return '';
  if (value.includes('@')) return value.split('@')[0];
  const parts = value.split(/\s+/);
  if (parts.length === 1) return parts[0];
  return `${parts[0]} ${parts[parts.length - 1].charAt(0).toUpperCase()}.`;
}

/**
 * Qui traite la demande (amélioration 24) : « vous » si c'est l'agent connecté, sinon son nom court ;
 * vide si la demande n'est pas en vérification ou si personne ne l'a prise.
 */
export function reviewerLabel(item: Enrollment, currentUserId: string | null | undefined): string {
  if (item.status !== 'EN_COURS_VERIFICATION' || !item.reviewerName) return '';
  return item.reviewerId && item.reviewerId === currentUserId
    ? 'vous'
    : shortName(item.reviewerName);
}
