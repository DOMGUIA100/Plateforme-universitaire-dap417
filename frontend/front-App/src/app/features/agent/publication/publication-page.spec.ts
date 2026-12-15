import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { PublicationPage, parseUeCodes } from './publication-page';

describe('PublicationPage', () => {
  let fixture: ComponentFixture<PublicationPage>;
  let http: HttpTestingController;
  let page: PublicationPage;
  let root: HTMLElement;

  beforeEach(async () => {
    TestBed.configureTestingModule({
      imports: [PublicationPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(PublicationPage);
    page = fixture.componentInstance;
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  function click(testId: string) {
    (root.querySelector(`[data-testid="${testId}"]`) as HTMLElement).click();
    fixture.detectChanges();
  }

  it('demande confirmation, rappelle ce qui sera publié, puis publie les UE choisies', async () => {
    page['form'].patchValue({
      academicYear: '2026-2027',
      semester: 'S1',
      ueCodes: 'inf411, DAP417',
    });
    fixture.detectChanges();
    click('publish-start');
    http.expectNone('/api/results/publication');
    const confirm = root.querySelector('[data-testid="publish-confirm"]');
    expect(confirm?.textContent).toContain('Semestre 1');
    expect(confirm?.textContent).toContain('INF411, DAP417');
    expect(confirm?.textContent).toContain('ne pourront plus être modifiées');

    const done = page.publish();
    const request = http.expectOne('/api/results/publication');
    expect(request.request.method).toBe('PATCH');
    expect(request.request.body).toEqual({
      academicYear: '2026-2027',
      semester: 'S1',
      ueCodes: ['INF411', 'DAP417'],
    });
    request.flush({ published: 84, academicYear: '2026-2027', semester: 'S1' });
    await done;
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="publish-report"]')?.textContent).toContain(
      '84 note(s) publiée(s)',
    );
    expect(root.querySelector('[data-testid="publish-confirm"]')).toBeNull();
  });

  it('sans UE : publie tout le semestre ; rien à publier → explication', async () => {
    page['form'].patchValue({ academicYear: '2026-2027', semester: 'S2', ueCodes: '' });
    click('publish-start');
    expect(root.querySelector('[data-testid="publish-confirm"]')?.textContent).toContain(
      'toutes les UE',
    );
    const done = page.publish();
    const request = http.expectOne('/api/results/publication');
    expect(request.request.body).toEqual({ academicYear: '2026-2027', semester: 'S2' });
    request.flush({ published: 0, academicYear: '2026-2027', semester: 'S2' });
    await done;
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="publish-report"]')?.textContent).toContain(
      "rien n'a été publié",
    );
  });

  it('« Annuler » revient au choix sans rien envoyer', () => {
    click('publish-start');
    expect(page['form'].controls.semester.disabled).toBe(true);
    page['cancel']();
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="publish-confirm"]')).toBeNull();
    expect(page['form'].controls.semester.enabled).toBe(true);
    http.expectNone('/api/results/publication');
  });

  it("année mal écrite : pas d'étape de confirmation", () => {
    page['form'].patchValue({ academicYear: '2026' });
    click('publish-start');
    expect(root.querySelector('[data-testid="publish-confirm"]')).toBeNull();
  });

  it('découpe les codes UE (virgules, espaces, points-virgules) sans doublon', () => {
    expect(parseUeCodes(' inf411, DAP417;mat401  inf411 ')).toEqual(['INF411', 'DAP417', 'MAT401']);
    expect(parseUeCodes('  ')).toEqual([]);
  });
});
