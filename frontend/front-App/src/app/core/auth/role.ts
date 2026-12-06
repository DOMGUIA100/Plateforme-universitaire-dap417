/** Rôles du contrat d'API (docs/api/openapi.yaml, schéma `Role`). */
export const ROLES = [
  'STUDENT',
  'INSCRIPTION_AGENT',
  'FINANCE_AGENT',
  'ACADEMIC_AGENT',
  'ADMIN',
] as const;

export type Role = (typeof ROLES)[number];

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
