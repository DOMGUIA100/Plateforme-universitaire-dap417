import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { demoSession } from '../../../core/auth/demo-session';
import { SessionService } from '../../../core/auth/session.service';
import { ApiMutations } from '../../../core/api/api-mutations';
import { StudentJourney } from './student-journey';

const page = <T>(content: T[]) => ({
  content,
  page: { size: 20, number: 0, totalElements: content.length, totalPages: 1 },
});

const DOCS = ['CNI', 'BACCALAUREAT', 'RELEVE_NOTES', 'PHOTO'].map((docType, i) => ({
  id: `d${i}`,
  docType,
  complianceStatus: 'CONFORME',
  uploadedAt: '2026-12-01T08:00:00Z',
}));

describe('StudentJourney', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([{ path: '**', children: [] }]),
        provideHttpClient(),
        provideHttpClientTesting(),
      ],
    });
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  async function render(
    answers: {
      profile?: 'ok' | 404 | 503;
      documents?: unknown[];
      enrollment?: unknown | null | 503;
      payments?: unknown[];
    } = {},
  ) {
    const fixture = TestBed.createComponent(StudentJourney);
    TestBed.tick();
    flush(answers);
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function flush(answers: Parameters<typeof render>[0] = {}) {
    const profile = http.expectOne('/api/students/me');
    if (answers!.profile === 404 || answers!.profile === 503) {
      profile.flush(null, { status: answers!.profile, statusText: 'x' });
    } else {
      profile.flush({ userId: 'u1' });
    }
    http
      .match((r) => r.url.endsWith('/documents'))
      .forEach((r) => r.flush(answers!.documents ?? []));
    const enrollment = http.expectOne((r) => r.url === '/api/enrollments/my');
    if (answers!.enrollment === 503) {
      enrollment.flush(null, { status: 503, statusText: 'x' });
    } else {
      enrollment.flush(page(answers!.enrollment ? [answers!.enrollment] : []));
    }
    http.expectOne((r) => r.url === '/api/payments/my').flush(page(answers!.payments ?? []));
  }

  const text = (root: HTMLElement) => root.textContent?.replace(/\s+/g, ' ') ?? '';

  it('sans profil : étape 1 sur 5, lien vers « Mon profil »', async () => {
    const root = await render({ profile: 404 });
    expect(text(root)).toContain('Étape 1 sur 5 : Créer mon profil');
    expect(root.querySelector('[aria-current="step"] a')?.getAttribute('href')).toBe(
      '/etudiant/profil',
    );
  });

  it('pièces déposées, demande soumise, non payée : étape « Payer les frais »', async () => {
    const root = await render({ documents: DOCS, enrollment: { id: 'e1', status: 'SOUMIS' } });
    expect(text(root)).toContain("Étape 4 sur 5 : Payer les frais d'inscription");
    expect(root.querySelectorAll('li.done').length).toBe(3);
  });

  it('inscription validée : parcours terminé et attestation proposée', async () => {
    const root = await render({
      documents: DOCS,
      enrollment: { id: 'e1', status: 'VALIDE' },
      payments: [{ id: 'p1', enrollmentId: 'e1', status: 'CONFIRME' }],
    });
    expect(text(root)).toContain('Parcours terminé');
    expect(root.querySelector('[data-testid="journey-next"] a')?.getAttribute('href')).toBe(
      '/etudiant/attestation',
    );
  });

  it("un service en panne : rien n'est affiché plutôt qu'une étape fausse", async () => {
    const root = await render({ enrollment: 503 });
    expect(root.querySelector('[data-testid="student-journey"]')).toBeNull();
  });

  it('relit le parcours à chaque changement de page', async () => {
    await render({ profile: 404 });
    await TestBed.inject(Router).navigateByUrl('/etudiant/pieces');
    TestBed.tick();
    flush({ profile: 'ok' });
  });

  it('se relit après une modification réussie (dépôt de pièce), sans changer de page', async () => {
    const root = await render({ documents: [] });
    expect(text(root)).toContain('Déposer mes 4 pièces');
    TestBed.inject(ApiMutations).changed();
    TestBed.tick();
    flush({ documents: DOCS });
    await new Promise((resolve) => setTimeout(resolve));
    TestBed.tick();
    expect(text(root)).toContain("Étape 3 sur 5 : Faire ma demande d'inscription");
  });
});
