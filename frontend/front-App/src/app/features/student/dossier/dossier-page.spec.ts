import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Enrollment, EnrollmentHistory } from '../../../shared/domain/enrollments';
import { DossierPage } from './dossier-page';

const ENROLLMENT: Enrollment = {
  id: 'e1',
  studentUserId: 'u1',
  matricule: 'ETU-2026-AB12C345',
  formationId: 'f1',
  formationCode: 'M1-INFO',
  formationTitle: 'Master 1 Informatique',
  academicYear: '2026-2027',
  type: 'INSCRIPTION',
  status: 'INCOMPLET',
  createdAt: '2026-12-03T08:00:00Z',
  updatedAt: '2026-12-03T08:00:00Z',
};

const HISTORY: EnrollmentHistory[] = [
  {
    id: 'h1',
    enrollmentId: 'e1',
    fromStatus: null,
    toStatus: 'INCOMPLET',
    comment: 'Pièces manquantes : CNI',
    correlationId: 'c1',
    createdAt: '2026-12-03T08:00:00Z',
  },
];

/** Laisse passer la réponse précédente : les ressources qui en dépendent lancent alors leur requête. */
async function settle(): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  TestBed.tick();
}

const page = (content: Enrollment[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: content.length ? 1 : 0 },
});

describe('DossierPage', () => {
  let fixture: ComponentFixture<DossierPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  async function open(enrollments: Enrollment[]) {
    TestBed.configureTestingModule({
      imports: [DossierPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DossierPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page(enrollments));
    await settle();
    if (enrollments.length) {
      http.expectOne(`/api/enrollments/${enrollments[0].id}/history`).flush(HISTORY);
    }
    await fixture.whenStable();
  }

  afterEach(() => http.verify());

  it("montre la demande, l'étape actuelle et l'historique", async () => {
    await open([ENROLLMENT, { ...ENROLLMENT, id: 'e0', status: 'REJETE', academicYear: '2025-2026' }]);
    expect(root.querySelector('[data-testid="dossier-current"]')?.textContent).toContain('Master 1 Informatique');
    expect(root.querySelector('[data-testid="timeline-summary"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="history-entry"]')?.textContent).toContain('Pièces manquantes : CNI');
    expect(root.textContent).toContain('Demandes précédentes');
  });

  it('sans demande, invite à en faire une', async () => {
    await open([]);
    expect(root.querySelector('[data-testid="state-empty"]')?.textContent).toContain("Aucune demande d'inscription");
  });

  it('un dossier INCOMPLET peut être soumis à nouveau ; demande et historique sont rechargés', async () => {
    await open([ENROLLMENT]);
    const resubmit = fixture.componentInstance.resubmit(ENROLLMENT);
    const post = http.expectOne('/api/enrollments/e1/resubmit');
    expect(post.request.method).toBe('POST');
    post.flush({ ...ENROLLMENT, status: 'SOUMIS' });
    await resubmit;
    TestBed.tick();
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([{ ...ENROLLMENT, status: 'SOUMIS' }]));
    http.expectOne('/api/enrollments/e1/history').flush(HISTORY);
  });

  it('affiche le refus de la nouvelle soumission (pièces encore manquantes)', async () => {
    await open([ENROLLMENT]);
    const resubmit = fixture.componentInstance.resubmit(ENROLLMENT);
    http.expectOne('/api/enrollments/e1/resubmit').flush(
      { title: 'ENROLLMENT_INCOMPLETE', status: 422, detail: 'Pièces toujours manquantes : CNI' },
      { status: 422, statusText: 'Unprocessable Entity' },
    );
    await resubmit;
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="dossier-error"]')?.textContent).toContain('Pièces toujours manquantes : CNI');
  });
});
