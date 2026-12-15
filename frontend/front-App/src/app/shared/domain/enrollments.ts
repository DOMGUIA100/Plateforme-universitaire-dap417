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

/**
 * Amélioration 22 : jours de calendrier restants jusqu'à la date limite (incluse) ; 0 le dernier jour,
 * négatif une fois passée.
 */
export function daysUntil(day: string, now: Date = new Date()): number {
  const [year, month, date] = day.split('-').map(Number);
  const target = Date.UTC(year, month - 1, date);
  const today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.round((target - today) / (24 * 3600 * 1000));
}

/** « aujourd'hui », « demain », « dans 12 jours ». */
export function closingLabel(days: number): string {
  return days <= 0 ? "aujourd'hui" : days === 1 ? 'demain' : `dans ${days} jours`;
}

/** À partir de quand la clôture est mise en avant. */
export const CLOSING_SOON_DAYS = 7;

export interface DeadlineNotice {
  formation: Formation;
  days: number;
  /** Dossier incomplet : il faut le compléter avant la clôture ; sinon il reste à s'inscrire. */
  incomplete: boolean;
}

/**
 * Carte « Date limite » du tableau de bord : sans demande (ou après un rejet), la clôture la plus proche
 * parmi les formations ouvertes ; dossier INCOMPLET, la clôture de sa formation. Rien dans les autres cas.
 */
export function deadlineNotice(
  formations: readonly Formation[],
  latest: Enrollment | null,
  now: Date = new Date(),
): DeadlineNotice | null {
  const open = formations
    .filter((formation) => !!formation.closesOn)
    .map((formation) => ({ formation, days: daysUntil(formation.closesOn!, now) }))
    .filter((item) => item.days >= 0)
    .sort((a, b) => a.days - b.days);
  if (latest && latest.status === 'INCOMPLET') {
    const own = open.find((item) => item.formation.id === latest.formationId);
    return own ? { ...own, incomplete: true } : null;
  }
  if (!latest || latest.status === 'REJETE') {
    return open.length ? { ...open[0], incomplete: false } : null;
  }
  return null;
}
