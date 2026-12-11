import {
  HttpErrorResponse,
  HttpEvent,
  HttpInterceptorFn,
  HttpResponse,
} from '@angular/common/http';
import { isDevMode } from '@angular/core';
import { catchError, map, throwError } from 'rxjs';

import { Problem } from './api-models';

/**
 * ADAPTATEUR TEMPORAIRE — à supprimer quand les écarts M2-1 à M2-4 (docs/api/CONVENTIONS.md §8)
 * seront corrigés dans les services. Constatés par docs/api/scripts/contract_smoke.py.
 *
 * Convertit à l'entrée du front les anciens formats vers ceux du contrat, pour que les écrans
 * fonctionnent dès maintenant avec les vrais services :
 * - M2-1 : erreur `ApiError` {timestamp, error, message, fieldErrors} → `Problem` ;
 * - M2-2 : validation en 400 avec `fieldErrors` → 422 ;
 * - M2-3 : `Page<T>` brut de Spring {content, totalElements, number…} → {content, page} ;
 * - M2-4 : dates sans fuseau (`LocalDateTime`, stockées en UTC) → suffixe `Z`.
 * Chaque conversion est signalée une fois dans la console en développement.
 */
export const legacyCompatInterceptor: HttpInterceptorFn = (request, next) => {
  if (!request.url.startsWith('/api/')) {
    return next(request);
  }
  return next(request).pipe(
    map((event: HttpEvent<unknown>) =>
      event instanceof HttpResponse && event.body !== null
        ? event.clone({ body: normalizeBody(event.body) })
        : event,
    ),
    catchError((error: unknown) =>
      throwError(() => (error instanceof HttpErrorResponse ? normalizeError(error) : error)),
    ),
  );
};

const warned = new Set<string>();

function warnOnce(gap: string, text: string): void {
  if (isDevMode() && !warned.has(gap)) {
    warned.add(gap);
    console.warn(`[contrat ${gap}] ${text} — converti par legacy-compat.interceptor.ts`);
  }
}

/** Date ISO sans fuseau : `2026-12-06T16:03:14.711` (LocalDateTime de Java). */
const LOCAL_DATE_TIME = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?$/;

export function normalizeBody(body: unknown): unknown {
  if (Array.isArray(body)) {
    return body.map(normalizeBody);
  }
  if (typeof body !== 'object' || body === null) {
    return body;
  }
  const source = body as Record<string, unknown>;

  if (isSpringPage(source)) {
    warnOnce('M2-3', 'page Spring brute au lieu de {content, page}');
    return {
      content: (source['content'] as unknown[]).map(normalizeBody),
      page: {
        size: source['size'],
        number: source['number'],
        totalElements: source['totalElements'],
        totalPages: source['totalPages'],
      },
    };
  }

  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(source)) {
    if (typeof value === 'string' && LOCAL_DATE_TIME.test(value)) {
      warnOnce('M2-4', `date sans fuseau horaire (${key})`);
      result[key] = `${value}Z`;
    } else {
      result[key] = normalizeBody(value);
    }
  }
  return result;
}

function isSpringPage(value: Record<string, unknown>): boolean {
  return (
    Array.isArray(value['content']) &&
    !('page' in value) &&
    typeof value['totalElements'] === 'number' &&
    typeof value['totalPages'] === 'number'
  );
}

export function normalizeError(error: HttpErrorResponse): HttpErrorResponse {
  const body = error.error as Record<string, unknown> | null;
  if (typeof body !== 'object' || body === null || 'title' in body || !('message' in body)) {
    return error;
  }
  warnOnce('M2-1', 'erreur ApiError au lieu de Problem');

  const fieldErrors = Array.isArray(body['fieldErrors'])
    ? (body['fieldErrors'] as { field: string; message: string }[])
    : [];
  const isValidation = error.status === 400 && fieldErrors.length > 0;
  if (isValidation) {
    warnOnce('M2-2', 'validation en 400 au lieu de 422');
  }
  const status = isValidation ? 422 : error.status;

  const problem: Problem = {
    type: 'about:blank',
    title: String(body['error'] ?? 'ERROR'),
    status,
    detail: String(body['message'] ?? ''),
    path: String(body['path'] ?? ''),
    correlationId: String(body['correlationId'] ?? ''),
    errors: fieldErrors.map(({ field, message }) => ({ field, message })),
  };
  return new HttpErrorResponse({
    error: problem,
    headers: error.headers,
    status,
    statusText: error.statusText,
    url: error.url ?? undefined,
  });
}
