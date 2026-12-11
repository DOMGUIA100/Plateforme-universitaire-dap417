import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';
import { TimeoutError } from 'rxjs';

import { Problem } from '../api/api-models';
import { UNAVAILABLE_MESSAGE, toUserError } from './user-error';

function problem(status: number, title: string, detail: string): Problem {
  return {
    type: 'about:blank',
    title,
    status,
    detail,
    path: '/api/test',
    correlationId: 'corr-123',
    errors: [],
  };
}

function httpError(status: number, body: unknown = null, headers = new HttpHeaders()) {
  return new HttpErrorResponse({ status, error: body, headers });
}

describe('toUserError', () => {
  it('affiche le detail du contrat pour une erreur métier (409)', () => {
    const error = toUserError(
      httpError(409, problem(409, 'ACTIVE_ENROLLMENT_EXISTS', 'Vous avez déjà une demande en cours.')),
    );
    expect(error.title).toBe('Action impossible');
    expect(error.message).toBe('Vous avez déjà une demande en cours.');
    expect(error.code).toBe('ACTIVE_ENROLLMENT_EXISTS');
    expect(error.correlationId).toBe('corr-123');
    expect(error.retryable).toBe(false);
  });

  it('propose de réessayer une panne de service (503) avec le message du cahier par défaut', () => {
    const error = toUserError(httpError(503));
    expect(error.title).toBe('Service indisponible');
    expect(error.message).toBe(UNAVAILABLE_MESSAGE);
    expect(error.retryable).toBe(true);
  });

  it('ne montre jamais le detail d’une erreur serveur inattendue (500)', () => {
    const error = toUserError(
      httpError(500, problem(500, 'INTERNAL', 'NullPointerException at EnrollmentService.java:42')),
    );
    expect(error.message).not.toContain('Exception');
    expect(error.title).toBe('Erreur inattendue');
    expect(error.retryable).toBe(true);
  });

  it('signale un serveur injoignable (statut 0)', () => {
    const error = toUserError(httpError(0));
    expect(error.title).toBe('Connexion impossible');
    expect(error.retryable).toBe(true);
  });

  it('demande de se reconnecter sur 401 sans proposer de réessayer', () => {
    const error = toUserError(httpError(401));
    expect(error.title).toBe('Session expirée');
    expect(error.retryable).toBe(false);
  });

  it('remonte les erreurs par champ (422)', () => {
    const body = {
      ...problem(422, 'VALIDATION_ERROR', 'Certains champs sont invalides.'),
      errors: [{ field: 'academicYear', message: 'Format attendu : AAAA-AAAA' }],
    };
    const error = toUserError(httpError(422, body));
    expect(error.fieldErrors).toEqual([{ field: 'academicYear', message: 'Format attendu : AAAA-AAAA' }]);
  });

  it("lit l'identifiant de corrélation dans l'en-tête si le corps n'en a pas", () => {
    const error = toUserError(httpError(404, null, new HttpHeaders({ 'X-Correlation-Id': 'hdr-9' })));
    expect(error.correlationId).toBe('hdr-9');
    expect(error.code).toBeNull();
  });

  it('traite une erreur non HTTP comme une erreur inattendue', () => {
    const error = toUserError(new TypeError('x is undefined'));
    expect(error.title).toBe('Erreur inattendue');
    expect(error.message).not.toContain('undefined');
    expect(error.status).toBeNull();
  });

  it('propose de réessayer après un délai dépassé, côté Gateway (504) ou navigateur', () => {
    expect(toUserError(new HttpErrorResponse({ status: 504 }))).toMatchObject({
      title: 'Délai dépassé',
      retryable: true,
    });
    expect(toUserError(new TimeoutError())).toMatchObject({ title: 'Délai dépassé', retryable: true });
  });
});
