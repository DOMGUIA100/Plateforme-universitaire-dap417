import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';

import { SEARCH_DELAY_MS, StudentPicker } from './student-picker';

const AMINA = {
  userId: '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f',
  matricule: 'ETU-2026-AB12C345',
  fullName: 'Amina MANGA',
  email: 'amina@univ.test',
};

@Component({
  imports: [ReactiveFormsModule, StudentPicker],
  template: `<app-student-picker [formControl]="control" testId="picker" />`,
})
class Host {
  readonly control = new FormControl('', { nonNullable: true, validators: Validators.required });
}

const settle = async (fixture: { detectChanges(): void }) => {
  await wait();
  fixture.detectChanges();
};
const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe('StudentPicker', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  async function setup() {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const input = root.querySelector<HTMLInputElement>('[data-testid="picker"]')!;
    const type = async (value: string) => {
      input.focus();
      input.value = value;
      input.dispatchEvent(new Event('input'));
      await wait(SEARCH_DELAY_MS + 20);
      TestBed.tick();
    };
    const statusText = () =>
      document.querySelector('[data-testid="student-search-status"]')?.textContent?.trim() ?? '';
    const hint = () =>
      root.querySelector('[data-testid="student-picker-hint"]')?.textContent?.trim();
    return {
      fixture,
      root,
      input,
      type,
      statusText,
      hint,
      control: fixture.componentInstance.control,
    };
  }

  it('cherche par nom après une pause de frappe, puis retient l’identifiant choisi', async () => {
    const { fixture, type, control, hint } = await setup();
    await type('manga');
    const request = http.expectOne((r) => r.url === '/api/students/search');
    expect(request.request.params.get('q')).toBe('manga');
    request.flush([AMINA]);
    await settle(fixture);
    const option = document.querySelector<HTMLElement>('[data-testid="student-option"]');
    expect(option?.textContent).toContain('Amina MANGA');
    option!.click();
    await settle(fixture);
    expect(control.value).toBe(AMINA.userId);
    expect(hint()).toContain('Étudiant choisi : Amina MANGA · ETU-2026-AB12C345');
  });

  it('modifier le texte après un choix annule le choix', async () => {
    const { fixture, type, control } = await setup();
    control.setValue(AMINA.userId);
    await settle(fixture);
    await type('autre');
    expect(control.value).toBe('');
    http.expectOne((r) => r.url === '/api/students/search').flush([]);
  });

  it('un seul caractère : demande d’en taper un deuxième, sans appeler le service', async () => {
    const { fixture, type, statusText } = await setup();
    await type('m');
    await settle(fixture);
    expect(statusText()).toContain('au moins 2 caractères');
    http.expectNone((r) => r.url === '/api/students/search');
  });

  it('aucun résultat : explique quoi vérifier', async () => {
    const { fixture, type, statusText } = await setup();
    await type('zzz');
    http.expectOne((r) => r.url === '/api/students/search').flush([]);
    await settle(fixture);
    expect(statusText()).toContain('Aucun étudiant ne correspond');
  });

  it('service refusé ou en panne : le message du service est montré dans la liste', async () => {
    const { fixture, type, statusText } = await setup();
    await type('manga');
    http
      .expectOne((r) => r.url === '/api/students/search')
      .flush(
        { title: 'FORBIDDEN', status: 403, detail: 'Recherche réservée au personnel.' },
        { status: 403, statusText: 'Forbidden' },
      );
    await settle(fixture);
    expect(statusText()).toContain('Recherche réservée au personnel.');
  });

  it('un identifiant collé est accepté tel quel, sans recherche', async () => {
    const { fixture, type, control, hint } = await setup();
    await type(`  ${AMINA.userId.toUpperCase()} `);
    await settle(fixture);
    expect(control.value).toBe(AMINA.userId);
    expect(hint()).toContain('sera vérifié à l’enregistrement'.replace('’', "'"));
    http.expectNone((r) => r.url === '/api/students/search');
  });
});
