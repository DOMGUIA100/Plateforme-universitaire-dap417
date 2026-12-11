import type { Role as ContractRole } from '../api/api-models';

/** Rôles du contrat d'API, dans l'ordre d'affichage. */
export const ROLES = [
  'STUDENT',
  'INSCRIPTION_AGENT',
  'FINANCE_AGENT',
  'ACADEMIC_AGENT',
  'ADMIN',
] as const;

export type Role = (typeof ROLES)[number];

/**
 * Garde-fou de compilation : si le contrat ajoute, retire ou renomme un rôle,
 * le build échoue ici tant que ROLES n'est pas mis à jour.
 */
const rolesMatchContract: [ContractRole] extends [Role]
  ? [Role] extends [ContractRole]
    ? true
    : never
  : never = true;
void rolesMatchContract;

export const ROLE_LABELS: Record<Role, string> = {
  STUDENT: 'Étudiant',
  INSCRIPTION_AGENT: 'Agent des inscriptions',
  FINANCE_AGENT: 'Agent financier',
  ACADEMIC_AGENT: 'Agent académique',
  ADMIN: 'Administrateur',
};

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}
