import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { Result, groupBySemester, weightedAverage } from '../../../shared/domain/results';
import { ResultsPage } from './results-page';

const base: Result = {
  id: 'r1',
  studentUserId: 'u1',
  academicYear: '2026-2027',
  semester: 'S1',
  ueCode: 'INF411',
  ueTitle: 'Architecture orientée services',
  credits: 6,
  grade: 14.5,
  status: 'VALIDE',
  publishedAt: '2027-02-10T09:00:00Z',
};

const RESULTS: Result[] = [
  base,
  { ...base, id: 'r2', ueCode: 'DAP417', ueTitle: 'Méthodes avancées', grade: 16 },
  { ...base, id: 'r3', ueCode: 'MAT401', ueTitle: 'Mathématiques', credits: 3, grade: 8 },
  { ...base, id: 'r4', academicYear: '2025-2026', semester: 'S2', ueCode: 'INF321', grade: 12 },
];

describe('ResultsPage', () => {
  let fixture: ComponentFixture<ResultsPage>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ResultsPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ResultsPage);
    root = fixture.nativeElement;
  });

  afterEach(() => http.verify());

  async function load(results: Result[]) {
    TestBed.tick();
    http.expectOne('/api/results/my').flush(results);
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('groupe les notes par semestre, année la plus récente d’abord, avec moyenne et crédits', async () => {
    await load(RESULTS);
    const semesters = root.querySelectorAll('[data-testid="semester"]');
    expect(semesters.length).toBe(2);
    expect(semesters[0].textContent).toContain('Semestre 1 · 2026-2027');
    // (14,5×6 + 16×6 + 8×3) / 15 = 13,8 ; MAT401 (8) non acquise : 12 crédits sur 15.
    expect(semesters[0].querySelector('[data-testid="semester-average"]')?.textContent).toContain(
      '13,8 / 20',
    );
    expect(semesters[0].querySelector('[data-testid="semester-credits"]')?.textContent).toContain(
      '12 / 15',
    );
    const rows = semesters[0].querySelectorAll('[data-testid="result-row"]');
    expect(rows[0].textContent).toContain('DAP417');
    expect(rows[1].textContent).toContain('14,5');
    expect(rows[2].textContent).toContain('UE non acquise');
  });

  it('filtre par année', async () => {
    await load(RESULTS);
    fixture.componentInstance['year'].set('2025-2026');
    fixture.detectChanges();
    const semesters = root.querySelectorAll('[data-testid="semester"]');
    expect(semesters.length).toBe(1);
    expect(semesters[0].textContent).toContain('Semestre 2 · 2025-2026');
  });

  it('aucune note publiée : message rassurant', async () => {
    await load([]);
    expect(root.textContent).toContain('Aucune note publiée pour le moment');
    expect(root.querySelector('[data-testid="print-results"]')).toBeNull();
  });
});

describe('results domain', () => {
  it('moyenne pondérée au centième, null sans crédit', () => {
    expect(weightedAverage([])).toBeNull();
    expect(
      weightedAverage([
        { ...base, grade: 10, credits: 1 },
        { ...base, grade: 15, credits: 2 },
      ]),
    ).toBe(13.33);
  });

  it('trie les UE par code dans chaque semestre', () => {
    const [group] = groupBySemester([base, { ...base, id: 'x', ueCode: 'ALG100' }]);
    expect(group.results.map((r) => r.ueCode)).toEqual(['ALG100', 'INF411']);
  });
});
