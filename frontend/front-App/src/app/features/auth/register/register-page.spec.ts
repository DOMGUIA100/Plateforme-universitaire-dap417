import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { authResponse } from '../../../core/auth/auth-testing';
import { SessionService } from '../../../core/auth/session.service';
import { RegisterPage } from './register-page';

describe('RegisterPage', () => {
  let fixture: ComponentFixture<RegisterPage>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;

  const type = (field: string, value: string) => {
    const input = root.querySelector<HTMLInputElement>(`[data-testid="register-${field}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const fillValid = () => {
    type('firstName', ' Amina ');
    type('lastName', 'MANGA');
    type('email', 'amina.manga@univ.test');
    type('password', 'Motdepasse2026!');
    type('confirm', 'Motdepasse2026!');
  };
  const submit = async () => {
    root.querySelector<HTMLButtonElement>('[data-testid="register-submit"]')!.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [RegisterPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(RegisterPage);
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('applique les règles du serveur avant tout envoi', async () => {
    type('email', 'a@b');
    type('password', 'court');
    type('confirm', 'autre');
    await submit();
    http.expectNone('/api/auth/register');
    const text = root.textContent!;
    expect(text).toContain('Le prénom est obligatoire.');
    expect(text).toContain("L'adresse e-mail n'est pas valide");
    expect(text).toContain('Le mot de passe doit contenir au moins 8 caractères.');
    expect(text).toContain('Les deux mots de passe ne sont pas identiques.');
  });

  it('refuse un mot de passe de plus de 72 octets (lettres accentuées)', async () => {
    fillValid();
    type('password', 'é'.repeat(40));
    type('confirm', 'é'.repeat(40));
    await submit();
    http.expectNone('/api/auth/register');
    expect(root.textContent).toContain('72 octets au plus');
  });

  it('crée le compte, ouvre la session étudiante et va au tableau de bord', async () => {
    fillValid();
    await submit();
    const request = http.expectOne('/api/auth/register');
    expect(request.request.body).toEqual({
      firstName: 'Amina',
      lastName: 'MANGA',
      email: 'amina.manga@univ.test',
      password: 'Motdepasse2026!',
    });
    request.flush(authResponse({ email: 'amina.manga@univ.test', name: 'Amina MANGA' }), {
      status: 201,
      statusText: 'Created',
    });
    await fixture.whenStable();
    expect(TestBed.inject(SessionService).role()).toBe('STUDENT');
    expect(navigate).toHaveBeenCalledWith('/etudiant');
  });

  it("409 : l'erreur s'affiche sous l'adresse et propose de se connecter", async () => {
    fillValid();
    await submit();
    http.expectOne('/api/auth/register').flush(
      {
        title: 'EMAIL_ALREADY_USED',
        status: 409,
        detail: 'Un compte existe déjà avec cette adresse e-mail.',
        path: '/api/auth/register',
        correlationId: 'req-409',
        errors: [],
      },
      { status: 409, statusText: 'Conflict' },
    );
    await fixture.whenStable();
    expect(root.textContent).toContain('Un compte existe déjà avec cette adresse e-mail.');
    expect(root.querySelector('[data-testid="email-taken"] a')?.getAttribute('href')).toBe(
      '/connexion',
    );
    expect(TestBed.inject(SessionService).isActive()).toBe(false);
  });

  it('422 : chaque erreur du serveur sous son champ', async () => {
    fillValid();
    await submit();
    http.expectOne('/api/auth/register').flush(
      {
        title: 'VALIDATION_ERROR',
        status: 422,
        detail: 'Certains champs sont invalides.',
        path: '/api/auth/register',
        correlationId: 'req-422',
        errors: [{ field: 'lastName', message: 'Le nom est trop long (100 caractères au plus).' }],
      },
      { status: 422, statusText: 'Unprocessable' },
    );
    await fixture.whenStable();
    expect(root.textContent).toContain('Le nom est trop long (100 caractères au plus).');
  });
});
