import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiMutations } from '../api/api-mutations';
import { testSession } from '../auth/test-session';
import { Role } from '../auth/role';
import { SessionService } from '../auth/session.service';
import { AttentionBadgesService } from './attention-badges.service';

const page = (totalElements: number) => ({
  content: [],
  page: { size: 1, number: 0, totalElements, totalPages: totalElements },
});

async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

describe('AttentionBadgesService — agents (point 18)', () => {
  let http: HttpTestingController;

  function start(role: Role) {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(SessionService).start(testSession(role));
    http = TestBed.inject(HttpTestingController);
    const service = TestBed.inject(AttentionBadgesService);
    TestBed.tick();
    // Le compteur de notifications de l'étudiant n'est pas en jeu ici.
    http.match((r) => r.url.includes('/api/notifications/')).forEach((r) => r.flush({ count: 0 }));
    return service;
  }

  afterEach(() => http.verify());

  it('agent des inscriptions : demandes soumises + suspendues = « à traiter »', async () => {
    const service = start('INSCRIPTION_AGENT');
    http
      .expectOne('/api/enrollments/stats')
      .flush({ counts: { SOUMIS: 3, A_VERIFIER: 1, VALIDE: 9 } });
    http.expectNone((r) => r.url.startsWith('/api/payments'));
    await settle();
    expect(service.badges()['/agent/inscriptions']).toEqual({ text: '4 à traiter', urgent: true });
  });

  it('agent financier : paiements en attente et alertes ouvertes ; rien quand tout est traité', async () => {
    const service = start('FINANCE_AGENT');
    http.expectNone('/api/enrollments/stats');
    http.expectOne((r) => r.url === '/api/payments').flush(page(2));
    http.expectOne((r) => r.url === '/api/payments/alerts').flush(page(0));
    await settle();
    expect(service.badges()['/agent/paiements']).toEqual({ text: '2 en attente', urgent: false });
    expect(service.badges()['/agent/alertes']).toBeUndefined();
  });

  it('se relit après une action réussie de l’agent', async () => {
    const service = start('FINANCE_AGENT');
    http.expectOne((r) => r.url === '/api/payments').flush(page(1));
    http.expectOne((r) => r.url === '/api/payments/alerts').flush(page(1));
    await settle();
    expect(service.badges()['/agent/alertes']).toEqual({ text: '1 ouverte', urgent: true });

    TestBed.inject(ApiMutations).changed();
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/payments').flush(page(0));
    http.expectOne((r) => r.url === '/api/payments/alerts').flush(page(0));
    await settle();
    expect(service.badges()).toEqual({});
  });

  it('un service en panne fait seulement disparaître le repère', async () => {
    const service = start('INSCRIPTION_AGENT');
    http.expectOne('/api/enrollments/stats').flush(null, { status: 503, statusText: 'x' });
    await settle();
    expect(service.badges()).toEqual({});
  });
});
