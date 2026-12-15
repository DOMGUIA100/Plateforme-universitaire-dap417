import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { demoSession } from '../../../core/auth/demo-session';
import { SessionService } from '../../../core/auth/session.service';
import { Enrollment, Formation } from '../../../shared/domain/enrollments';
import { EnrollmentPage } from './enrollment-page';

const FORMATIONS: Formation[] = [
  {
    id: 'f1',
    code: 'M1-INFO',
    title: 'Master 1 Informatique',
    academicYear: '2026-2027',
    tuitionFee: 50000,
  },
  {
    id: 'f2',
    code: 'L3-MATH',
    title: 'Licence 3 Mathématiques',
    academicYear: '2026-2027',
    tuitionFee: 50001,
  },
];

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
  page: { size: 1, number: 0, totalElements: content.length, totalPages: content.length ? 1 : 0 },
});

describe('EnrollmentPage', () => {
  let fixture: ComponentFixture<EnrollmentPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  async function open(mine: Enrollment[], withSession = false) {
    TestBed.configureTestingModule({
      imports: [EnrollmentPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    if (withSession) {
      TestBed.inject(SessionService).start(demoSession('STUDENT'));
    }
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(EnrollmentPage);
    root = fixture.nativeElement;
    TestBed.tick();
    http.expectOne('/api/formations').flush(FORMATIONS);
    http.expectOne((r) => r.url === '/api/enrollments/my').flush(page(mine));
    await fixture.whenStable();
  }

  // Une session laissée par un autre fichier de test chargerait les pièces : on part sans session.
  beforeEach(() => sessionStorage.clear());
  afterEach(() => {
    http.verify();
    sessionStorage.clear();
  });

  it('une demande en cours remplace le formulaire par son suivi (RG6)', async () => {
    await open([ENROLLMENT]);
    expect(root.querySelector('[data-testid="enrollment-active"]')?.textContent).toContain(
      '2026-2027',
    );
    expect(root.querySelector('[data-testid="formation-option"]')).toBeNull();
  });

  it('après un rejet, une nouvelle demande est possible', async () => {
    await open([{ ...ENROLLMENT, status: 'REJETE' }]);
    expect(root.querySelectorAll('[data-testid="formation-option"]').length).toBe(2);
  });

  it('demande de choisir une formation avant l’envoi', async () => {
    await open([]);
    fixture.componentInstance.submit();
    await fixture.whenStable();
    http.expectNone('/api/enrollments');
    expect(root.querySelector('[data-testid="choose-formation"]')).not.toBeNull();
  });

  it('envoie la formation, son année et le type, puis ouvre le suivi du dossier', async () => {
    await open([]);
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture.componentInstance['select']('f2');
    fixture.componentInstance['type'].set('REINSCRIPTION');
    fixture.componentInstance.submit();
    const post = http.expectOne('/api/enrollments');
    expect(post.request.body).toEqual({
      formationId: 'f2',
      academicYear: '2026-2027',
      type: 'REINSCRIPTION',
    });
    post.flush({ ...ENROLLMENT, status: 'INCOMPLET' }, { status: 201, statusText: 'Created' });
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/etudiant/dossier');
  });

  it('affiche le refus du service (409)', async () => {
    await open([]);
    fixture.componentInstance['select']('f1');
    fixture.componentInstance.submit();
    http
      .expectOne('/api/enrollments')
      .flush(
        {
          title: 'ACTIVE_ENROLLMENT_EXISTS',
          status: 409,
          detail: 'Une demande active existe déjà pour cette année.',
        },
        { status: 409, statusText: 'Conflict' },
      );
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="enrollment-error"]')?.textContent).toContain(
      'Une demande active existe déjà pour cette année.',
    );
  });

  it('montre un récapitulatif et prévient quand des pièces manquent ou sont refusées', async () => {
    await open([], true);
    fixture.componentInstance['select']('f1');
    TestBed.tick();
    http
      .expectOne((r) => r.url.endsWith('/documents'))
      .flush([
        {
          id: 'd1',
          docType: 'CNI',
          complianceStatus: 'CONFORME',
          uploadedAt: '2026-12-01T08:00:00Z',
        },
        {
          id: 'd2',
          docType: 'PHOTO',
          complianceStatus: 'NON_CONFORME',
          uploadedAt: '2026-12-01T08:00:00Z',
        },
      ]);
    await fixture.whenStable();

    const recap = root.querySelector('[data-testid="enrollment-recap"]')!;
    expect(recap.textContent).toContain('Master 1 Informatique');
    expect(recap.querySelector('[data-testid="recap-missing"]')?.textContent).toContain('Photo');
    expect(recap.querySelector('[data-testid="recap-missing"]')?.textContent).not.toContain(
      'Carte nationale',
    );
    expect(root.querySelector('[data-testid="enrollment-submit"]')?.textContent).toContain(
      'Confirmer et envoyer',
    );
  });
});
