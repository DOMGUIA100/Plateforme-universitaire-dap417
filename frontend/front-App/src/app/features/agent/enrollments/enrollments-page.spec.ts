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
    first.flush(page([ENROLLMENT, { ...ENROLLMENT, id: 'e2', matricule: 'ETU-2026-ZZ99Y888', resubmittedAt: '2026-12-05T09:00:00Z' }]));
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('liste les demandes avec un lien vers chaque dossier', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.textContent).toContain('ETU-2026-AB12C345');
    expect(root.querySelector('[data-testid="open-enrollment"]')?.getAttribute('href')).toBe('/agent/inscriptions/e1');
  });

  it('distingue un nouveau dossier d\'un dossier révisé par l\'étudiant', () => {
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="new-tag"]')?.textContent).toContain('Nouveau');
    expect(root.querySelector('[data-testid="revised-tag"]')?.textContent).toContain('Révisé le 5');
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
});
