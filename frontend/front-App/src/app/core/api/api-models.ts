/**
 * Types du contrat d'API, issus de `api-types.ts`, lui-même généré depuis docs/api/openapi.yaml.
 * Ne jamais modifier api-types.ts à la main : `cd docs/api && npm run types`.
 */
import type { components } from './api-types';

/** Tous les schémas du contrat : `Schemas['Payment']`, `Schemas['Enrollment']`… */
export type Schemas = components['schemas'];

export type PageMetadata = Schemas['PageMetadata'];
export type Problem = Schemas['Problem'];
export type Role = Schemas['Role'];
export type EnrollmentStatus = Schemas['EnrollmentStatus'];

/** Réponse paginée générique : `{ content, page }` (mode VIA_DTO de Spring Data). */
export interface Page<T> {
  content: T[];
  page: PageMetadata;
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
