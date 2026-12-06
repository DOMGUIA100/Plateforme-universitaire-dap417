/**
 * Types transverses du contrat d'API (docs/api/openapi.yaml).
 * Les types complets de chaque ressource seront générés par `npm run types` (openapi-typescript).
 */

/** Schéma `PageMetadata` : pagination Spring Data (mode VIA_DTO). */
export interface PageMetadata {
  size: number;
  /** Numéro de page, à partir de 0. */
  number: number;
  totalElements: number;
  totalPages: number;
}

/** Réponse paginée : `{ content, page }`. */
export interface Page<T> {
  content: T[];
  page: PageMetadata;
}

/** Schéma `Problem` : format d'erreur unique (RFC 9457, exigence N4). */
export interface Problem {
  type?: string;
  /** Code stable en majuscules, par exemple `ENROLLMENT_INCOMPLETE`. */
  title: string;
  status: number;
  /** Message en français, affichable tel quel. */
  detail: string;
  path: string;
  correlationId: string;
  errors: { field: string; message: string }[];
}

export function isProblem(value: unknown): value is Problem {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return typeof candidate['title'] === 'string' && typeof candidate['status'] === 'number';
}

export function isPage(value: unknown): value is Page<unknown> {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const candidate = value as Record<string, unknown>;
  return Array.isArray(candidate['content']) && typeof candidate['page'] === 'object';
}
