import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { demoSession } from '../../../core/auth/demo-session';
import { SessionService } from '../../../core/auth/session.service';
import { StudentDashboard } from './student-dashboard';

const page = <T>(content: T[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

const ENROLLMENT = {
  id: 'e1',
  studentUserId: 'u1',
  matricule: 'ETU-2026-AB12C345',
  formationId: 'f1',
  formationCode: 'M1-INFO',
  formationTitle: 'Master 1 Informatique',
  academicYear: '2026-2027',
  type: 'INSCRIPTION',
  status: 'SOUMIS',
  createdAt: '2026-12-01T10:00:00Z',
  updatedAt: '2026-12-01T10:00:00Z',
};

describe('StudentDashboard', () => {
  let fixture: ComponentFixture<StudentDashboard>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(async () => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      imports: [StudentDashboard],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(StudentDashboard);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne('/api/notifications/my/unread-count').flush({ count: 0 });
    http.expectOne('/api/students/me').flush({ userId: 'u1' });
    http.expectOne((r) => r.url.endsWith('/documents')).flush([]);
  });

  const card = (name: string) => root.querySelector(`[data-testid="card-${name}"]`)!;

  it('garde les autres cartes utilisables quand le service des paiements est arrêté (N6)', async () => {
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([ENROLLMENT]));
    http
      .expectOne((r) => r.url === '/api/payments/my')
      .flush(
        {
          title: 'SERVICE_UNAVAILABLE',
          status: 503,
          detail: 'Service des paiements indisponible.',
        },
        { status: 503, statusText: 'Service Unavailable' },
      );
    http.expectOne((r) => r.url === '/api/notifications/my').flush(page([]));
    await fixture.whenStable();

    expect(card('enrollment').textContent).toContain('Master 1 Informatique');
    expect(card('payments').querySelector('[data-testid="state-error"]')).not.toBeNull();
    expect(card('notifications').querySelector('[data-testid="state-empty"]')).not.toBeNull();
    // Paiements inconnus : on ne pousse pas à payer, on renvoie vers le dossier.
    expect(root.querySelector('[data-testid="next-action"]')?.textContent).toContain(
      'Suivre mon dossier',
    );
  });

  it('accueille l’étudiant au premier passage, puis plus jamais une fois la carte fermée', async () => {
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([]));
    http.expectOne((r) => r.url === '/api/payments/my').flush(page([]));
    http.expectOne((r) => r.url === '/api/notifications/my').flush(page([]));
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="welcome-card"]')?.textContent).toContain(
      'quatre temps',
    );

    root.querySelector<HTMLButtonElement>('[data-testid="welcome-dismiss"]')!.click();
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="welcome-card"]')).toBeNull();

    const again = TestBed.createComponent(StudentDashboard);
    TestBed.tick();
    http
      .match(() => true)
      .forEach((request) =>
        request.flush(request.request.url.endsWith('/documents') ? [] : page([])),
      );
    await again.whenStable();
    expect(again.nativeElement.querySelector('[data-testid="welcome-card"]')).toBeNull();
  });

  it("propose de faire une demande quand l'étudiant n'en a aucune", async () => {
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([]));
    http.expectOne((r) => r.url === '/api/payments/my').flush(page([]));
    http.expectOne((r) => r.url === '/api/notifications/my').flush(page([]));
    await fixture.whenStable();

    expect(card('enrollment').querySelector('[data-testid="state-empty"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="next-action"]')?.getAttribute('href')).toBe(
      '/etudiant/inscription',
    );
  });

  it('montre « Vos étapes » avec l’étape en cours mise en avant', async () => {
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page([]));
    http.expectOne((r) => r.url === '/api/payments/my').flush(page([]));
    http.expectOne((r) => r.url === '/api/notifications/my').flush(page([]));
    await fixture.whenStable();

    const progress = card('progress');
    expect(progress.textContent).toContain('1 / 5');
    const current = progress.querySelector('[aria-current="step"]');
    expect(current?.textContent).toContain('Déposer mes 4 pièces');
    expect(current?.querySelector('a')?.getAttribute('href')).toBe('/etudiant/pieces');
  });
});
