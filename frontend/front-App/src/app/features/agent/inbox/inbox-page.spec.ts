import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { demoSession } from '../../../core/auth/demo-session';
import { Role } from '../../../core/auth/role';
import { SessionService } from '../../../core/auth/session.service';
import { InboxPage } from './inbox-page';

const page = (content: unknown[], totalElements = content.length) => ({
  content,
  page: { size: 5, number: 0, totalElements, totalPages: 1 },
});

const enrollment = (id: string, extra: Record<string, unknown> = {}) => ({
  id,
  matricule: `ETU-2026-${id}`,
  formationTitle: 'Master 1 Informatique',
  createdAt: '2026-12-01T08:00:00Z',
  ...extra,
});

describe('InboxPage (point 17)', () => {
  let http: HttpTestingController;

  async function render(role: Role) {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [InboxPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(SessionService).start(demoSession(role));
    http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(InboxPage);
    TestBed.tick();
    return fixture;
  }

  const sectionOf = (root: HTMLElement, key: string) =>
    root.querySelector<HTMLElement>(`[data-section="${key}"]`)!;

  afterEach(() => http.verify());

  it("agent des inscriptions : nouvelles demandes, réponses d'étudiants, validations suspendues", async () => {
    const fixture = await render('INSCRIPTION_AGENT');
    http.expectNone((r) => r.url.startsWith('/api/payments'));
    const byStatus = (status: string) =>
      http.expectOne((r) => r.url === '/api/enrollments' && r.params.get('status') === status);
    const submitted = byStatus('SOUMIS');
    expect(submitted.request.params.get('sort')).toBe('oldest');
    submitted.flush(page([enrollment('A1'), enrollment('A2')], 7));
    byStatus('EN_COURS_VERIFICATION').flush(
      page([enrollment('B1', { studentRepliedAt: '2026-12-10T09:00:00Z' }), enrollment('B2')]),
    );
    byStatus('A_VERIFIER').flush(page([]));
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(
      sectionOf(root, 'submitted').querySelector('[data-testid="inbox-count"]')?.textContent,
    ).toBe('7');
    expect(sectionOf(root, 'submitted').querySelectorAll('[data-testid="inbox-item"]').length).toBe(
      2,
    );
    expect(
      sectionOf(root, 'submitted').querySelector('[data-testid="inbox-all"]')?.getAttribute('href'),
    ).toBe('/agent/inscriptions?statut=SOUMIS');
    // Seule la demande où l'étudiant a répondu figure dans « Réponses des étudiants ».
    const replies = sectionOf(root, 'replies');
    expect(replies.querySelector('[data-testid="inbox-count"]')?.textContent).toBe('1');
    expect(replies.textContent).toContain('ETU-2026-B1');
    expect(replies.textContent).toContain("L'étudiant a répondu");
    expect(replies.querySelector('[data-testid="inbox-item"]')?.getAttribute('href')).toBe(
      '/agent/inscriptions/B1',
    );
    expect(sectionOf(root, 'suspended').textContent).toContain('Rien en attente.');
    expect(root.querySelector('[data-testid="inbox-clear"]')).toBeNull();
  });

  it('agent financier : une rubrique en panne est signalée, les autres restent affichées', async () => {
    const fixture = await render('FINANCE_AGENT');
    http.expectNone((r) => r.url === '/api/enrollments');
    http
      .expectOne((r) => r.url === '/api/payments')
      .flush(
        page([{ id: 'p1', paymentRef: 'PAY-1', amount: 50000, createdAt: '2026-12-02T10:00:00Z' }]),
      );
    http
      .expectOne((r) => r.url === '/api/payments/alerts')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(sectionOf(root, 'payments').textContent).toContain('PAY-1');
    expect(sectionOf(root, 'alerts').querySelector('[data-testid="inbox-failure"]')).not.toBeNull();
    expect(sectionOf(root, 'alerts').querySelector('[data-testid="inbox-count"]')).toBeNull();
  });

  it('tout est traité : un message le dit clairement', async () => {
    const fixture = await render('FINANCE_AGENT');
    http.expectOne((r) => r.url === '/api/payments').flush(page([]));
    http.expectOne((r) => r.url === '/api/payments/alerts').flush(page([]));
    await fixture.whenStable();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="inbox-clear"]')
        ?.textContent,
    ).toContain('Rien à traiter pour le moment');
  });
});
