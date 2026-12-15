import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Enrollment } from '../../../shared/domain/enrollments';
import { AgentEnrollmentsPage } from './enrollments-page';

const ENROLLMENT: Enrollment = {
  id: 'e1',
  studentUserId: 'u1',
  matricule: 'ETU-2026-AB12C345',
  formationId: 'f1',
  formationCode: 'M1-INFO',
  formationTitle: 'Master 1 Informatique',
  academicYear: '2026-2027',
  type: 'INSCRIPTION',
  status: 'SOUMIS',
  createdAt: '2026-12-03T08:00:00Z',
  updatedAt: '2026-12-03T08:00:00Z',
};

const page = (content: Enrollment[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

describe('AgentEnrollmentsPage', () => {
  let fixture: ComponentFixture<AgentEnrollmentsPage>;
  let http: HttpTestingController;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [AgentEnrollmentsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AgentEnrollmentsPage);
    TestBed.tick();
    const first = http.expectOne((r) => r.url === '/api/enrollments');
    expect(first.request.params.has('status')).toBe(false);
    expect(first.request.params.get('sort')).toBe('oldest');
    http.expectOne('/api/enrollments/stats').flush({
      counts: {
        SOUMIS: 12,
        INCOMPLET: 3,
        EN_COURS_VERIFICATION: 2,
        A_VERIFIER: 0,
        VALIDE: 40,
        REJETE: 5,
      },
    });
    first.flush(
      page([
        ENROLLMENT,
        {
          ...ENROLLMENT,
          id: 'e2',
          matricule: 'ETU-2026-ZZ99Y888',
          resubmittedAt: '2026-12-05T09:00:00Z',
          paymentRef: 'PAY-2026-00042',
        },
      ]),
    );
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('liste les demandes avec un lien vers chaque dossier', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('ETU-2026-AB12C345');
    expect(root.querySelector('[data-testid="open-enrollment"]')?.getAttribute('href')).toBe(
      '/agent/inscriptions/e1',
    );
  });

  it("distingue un nouveau dossier d'un dossier révisé par l'étudiant", () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="new-tag"]')?.textContent).toContain('Nouveau');
    expect(root.querySelector('[data-testid="revised-tag"]')?.textContent).toContain('Révisé le 5');
  });

  it('signale les dossiers dont les frais sont déjà payés', () => {
    const root: HTMLElement = fixture.nativeElement;
    const tags = root.querySelectorAll('[data-testid="paid-tag"]');
    expect(tags.length).toBe(1);
    expect(tags[0].textContent).toContain('Frais payés');
    expect(tags[0].getAttribute('title')).toContain('PAY-2026-00042');
  });

  it('filtre par statut en repartant de la première page', async () => {
    fixture.componentInstance['pageIndex'].set(2);
    fixture.componentInstance['onStatus']('EN_COURS_VERIFICATION');
    TestBed.tick();
    const request = http.expectOne((r) => r.url === '/api/enrollments');
    expect(request.request.params.get('status')).toBe('EN_COURS_VERIFICATION');
    expect(request.request.params.get('page')).toBe('0');
    request.flush(page([]));
  });

  it('filtre sans résultat : « Effacer les filtres » remet toute la file, recherche comprise', async () => {
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector<HTMLInputElement>('[data-testid="queue-search"]')!;
    input.value = 'zzz';
    fixture.componentInstance['query'].set('zzz');
    fixture.componentInstance['onStatus']('REJETE');
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments').flush(page([]));
    await fixture.whenStable();
    const clear = root.querySelector<HTMLButtonElement>('[data-testid="clear-filters"]');
    expect(clear?.textContent).toContain('Effacer les filtres');
    clear!.click();
    TestBed.tick();
    const all = http.expectOne((r) => r.url === '/api/enrollments');
    expect(all.request.params.has('status')).toBe(false);
    expect(all.request.params.has('q')).toBe(false);
    expect(input.value).toBe('');
    all.flush(page([ENROLLMENT]));
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="clear-filters"]')).toBeNull();
  });

  it('montre les compteurs à traiter ; un clic filtre sur ce statut', async () => {
    const root: HTMLElement = fixture.nativeElement;
    const counters = root.querySelectorAll<HTMLButtonElement>('[data-testid="queue-counter"]');
    expect(counters[0].textContent).toContain('12 à prendre en charge');
    counters[0].click();
    TestBed.tick();
    const request = http.expectOne((r) => r.url === '/api/enrollments');
    expect(request.request.params.get('status')).toBe('SOUMIS');
    request.flush(page([]));
    await fixture.whenStable();
    expect(counters[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('recherche par matricule ou formation et change l’ordre de la file', () => {
    fixture.componentInstance['query'].set('ab12');
    TestBed.tick();
    const search = http.expectOne((r) => r.url === '/api/enrollments');
    expect(search.request.params.get('q')).toBe('ab12');
    search.flush(page([]));

    fixture.componentInstance['onSort']('newest');
    TestBed.tick();
    const sorted = http.expectOne((r) => r.url === '/api/enrollments');
    expect(sorted.request.params.get('sort')).toBe('newest');
    sorted.flush(page([]));
  });

  it('signale une demande qui attend depuis plus de 3 jours', () => {
    const page = fixture.componentInstance as unknown as {
      isOld: (e: Enrollment) => boolean;
      ageDays: (e: Enrollment, now?: number) => number;
    };
    const old = { ...ENROLLMENT, createdAt: new Date(Date.now() - 5 * 86_400_000).toISOString() };
    expect(page.isOld(old)).toBe(true);
    expect(page.isOld({ ...old, status: 'VALIDE' })).toBe(false);
    expect(page.isOld({ ...old, resubmittedAt: new Date().toISOString() })).toBe(false);
  });
});
