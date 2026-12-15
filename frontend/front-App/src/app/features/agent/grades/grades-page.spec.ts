import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { Result, currentAcademicYear } from '../../../shared/domain/results';
import { GradesPage, MAX_CSV_BYTES } from './grades-page';

const STUDENT = '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f';

const DRAFT: Result = {
  id: 'r1',
  studentUserId: STUDENT,
  academicYear: '2026-2027',
  semester: 'S1',
  ueCode: 'INF411',
  ueTitle: 'Architecture orientée services',
  credits: 6,
  grade: 14.5,
  status: 'BROUILLON',
  publishedAt: null,
};

describe('GradesPage', () => {
  let fixture: ComponentFixture<GradesPage>;
  let http: HttpTestingController;
  let page: GradesPage;
  let root: HTMLElement;
  const settle = () => new Promise((resolve) => setTimeout(resolve));

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [GradesPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(GradesPage);
    page = fixture.componentInstance;
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it("enregistre une note en brouillon (virgule acceptée) puis affiche les notes de l'étudiant", async () => {
    page['form'].setValue({
      studentUserId: STUDENT,
      academicYear: '2026-2027',
      semester: 'S1',
      ueCode: ' inf411 ',
      ueTitle: 'Architecture orientée services',
      credits: 6,
      grade: '14,5',
    });
    const done = page.save();
    const post = http.expectOne('/api/results');
    expect(post.request.body).toEqual({
      studentUserId: STUDENT,
      academicYear: '2026-2027',
      semester: 'S1',
      ueCode: 'INF411',
      ueTitle: 'Architecture orientée services',
      credits: 6,
      grade: 14.5,
    });
    post.flush(DRAFT, { status: 201, statusText: 'Created' });
    await done;
    TestBed.tick();
    http.expectOne(`/api/results/student/${STUDENT}`).flush([DRAFT]);
    await fixture.whenStable();
    fixture.detectChanges();
    // L'étudiant, l'année et le semestre restent pour la note suivante.
    expect(page['form'].controls.studentUserId.value).toBe(STUDENT);
    expect(page['form'].controls.ueCode.value).toBe('');
    expect(root.querySelector('[data-testid="student-results"]')?.textContent).toContain(
      'Brouillon',
    );
  });

  it('refuse une note hors barème sans appeler le service', async () => {
    page['form'].patchValue({ studentUserId: STUDENT, ueCode: 'X', ueTitle: 'Y', grade: '20,5' });
    await page.save();
    http.expectNone('/api/results');
    expect(page['form'].controls.grade.invalid).toBe(true);
    expect(page['message']('grade')).toContain('entre 0 et 20');
  });

  it('note déjà publiée : affiche le refus du service', async () => {
    page['form'].patchValue({
      studentUserId: STUDENT,
      ueCode: 'INF411',
      ueTitle: 'UE',
      grade: '12',
    });
    const done = page.save();
    http
      .expectOne('/api/results')
      .flush(
        { title: 'RESULT_ALREADY_PUBLISHED', status: 409, detail: 'Cette note est déjà publiée.' },
        { status: 409, statusText: 'Conflict' },
      );
    await done;
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="draft-error"]')?.textContent).toContain(
      'déjà publiée',
    );
  });

  it('importe un CSV et liste les lignes rejetées avec leur numéro', async () => {
    const file = new File(['studentUserId;...'], 'notes.csv', { type: 'text/csv' });
    const done = page.importCsv(file);
    const request = http.expectOne('/api/results/import');
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('file')).toBeTruthy();
    request.flush(
      {
        imported: 41,
        rejected: 1,
        errors: [{ line: 17, message: 'La note doit être comprise entre 0 et 20.' }],
      },
      { status: 201, statusText: 'Created' },
    );
    await done;
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="import-report"]')?.textContent).toContain(
      '41 note(s)',
    );
    const rows = root.querySelectorAll('[data-testid="import-error-row"]');
    expect(rows.length).toBe(1);
    expect(rows[0].textContent).toContain('17');
  });

  it('refuse un fichier qui n’est pas un CSV ou trop gros, sans appel', async () => {
    await page.importCsv(new File(['x'], 'notes.xlsx'));
    expect(page['importError']()).toContain('.csv');
    const big = new File([new Uint8Array(MAX_CSV_BYTES + 1)], 'notes.csv');
    await page.importCsv(big);
    expect(page['importError']()).toContain('1 Mo');
    http.expectNone('/api/results/import');
  });

  it('en-tête invalide : message du service', async () => {
    const done = page.importCsv(new File(['a;b'], 'notes.csv'));
    http
      .expectOne('/api/results/import')
      .flush(
        {
          title: 'INVALID_CSV',
          status: 422,
          detail: "La première ligne doit être exactement l'en-tête.",
        },
        { status: 422, statusText: 'Unprocessable' },
      );
    await done;
    await settle();
    expect(page['importError']()).toContain("l'en-tête");
  });

  it('année universitaire par défaut : celle en cours', () => {
    expect(page['form'].controls.academicYear.value).toBe(currentAcademicYear());
    expect(currentAcademicYear(new Date(2026, 11, 15))).toBe('2026-2027');
    expect(currentAcademicYear(new Date(2027, 5, 1))).toBe('2026-2027');
    expect(currentAcademicYear(new Date(2027, 8, 1))).toBe('2027-2028');
  });
});
