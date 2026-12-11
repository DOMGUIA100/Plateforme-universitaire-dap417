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
