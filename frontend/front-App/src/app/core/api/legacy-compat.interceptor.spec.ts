import { HttpErrorResponse } from '@angular/common/http';

import { normalizeBody, normalizeError } from './legacy-compat.interceptor';

describe('legacy-compat (écarts M2-1 à M2-4)', () => {
  it('convertit une page Spring brute en {content, page} (M2-3)', () => {
    const spring = {
      content: [{ id: 'e1' }],
      pageable: {},
      totalElements: 1,
      totalPages: 1,
      size: 20,
      number: 0,
      first: true,
      last: true,
      empty: false,
    };
    expect(normalizeBody(spring)).toEqual({
      content: [{ id: 'e1' }],
      page: { size: 20, number: 0, totalElements: 1, totalPages: 1 },
    });
  });

  it('laisse intacte une page déjà conforme', () => {
    const page = { content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } };
    expect(normalizeBody(page)).toEqual(page);
  });

  it('ajoute le fuseau UTC aux dates sans fuseau, y compris en profondeur (M2-4)', () => {
    expect(
      normalizeBody({ content: [{ createdAt: '2026-12-06T16:03:14.711' }], totalElements: 1, totalPages: 1 }),
    ).toMatchObject({ content: [{ createdAt: '2026-12-06T16:03:14.711Z' }] });
    expect(normalizeBody({ birthDate: '2004-03-12', at: '2026-12-06T16:03:14Z' })).toEqual({
      birthDate: '2004-03-12',
      at: '2026-12-06T16:03:14Z',
    });
  });

  it('convertit ApiError en Problem et une validation 400 en 422 (M2-1, M2-2)', () => {
    const legacy = new HttpErrorResponse({
      status: 400,
      error: {
        timestamp: '2026-12-06T16:04:20Z',
        status: 400,
        error: 'VALIDATION_ERROR',
        message: 'Certains champs sont invalides.',
        path: '/api/students/profile',
        correlationId: 'a53f05a2',
        fieldErrors: [{ field: 'lastName', message: 'obligatoire' }],
      },
    });
    const converted = normalizeError(legacy);
    expect(converted.status).toBe(422);
    expect(converted.error).toEqual({
      type: 'about:blank',
      title: 'VALIDATION_ERROR',
      status: 422,
      detail: 'Certains champs sont invalides.',
      path: '/api/students/profile',
      correlationId: 'a53f05a2',
      errors: [{ field: 'lastName', message: 'obligatoire' }],
    });
  });

  it('ne touche pas une erreur déjà au format Problem, ni une 401 sans corps', () => {
    const problem = new HttpErrorResponse({ status: 409, error: { title: 'CONFLICT', status: 409 } });
    expect(normalizeError(problem)).toBe(problem);
    const empty = new HttpErrorResponse({ status: 401, error: null });
    expect(normalizeError(empty)).toBe(empty);
  });
});
