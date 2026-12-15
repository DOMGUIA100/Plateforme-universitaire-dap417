import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { authResponse } from '../../../core/auth/auth-testing';
import { SessionService } from '../../../core/auth/session.service';
import { LoginPage } from './login-page';

const problem = (
  status: number,
  title: string,
  detail: string,
  errors: { field: string; message: string }[] = [],
) => ({
  type: 'about:blank',
  title,
  status,
  detail,
  path: '/api/auth/login',
  correlationId: 'req-test',
  errors,
});

describe('LoginPage', () => {
  let fixture: ComponentFixture<LoginPage>;
  let http: HttpTestingController;
  let root: HTMLElement;
  let navigate: ReturnType<typeof vi.spyOn>;

  const type = (testId: string, value: string) => {
    const input = root.querySelector<HTMLInputElement>(`[data-testid="${testId}"]`)!;
    input.value = value;
    input.dispatchEvent(new Event('input'));
  };
  const submit = async () => {
    root.querySelector<HTMLButtonElement>('[data-testid="login-submit"]')!.click();
    await fixture.whenStable();
  };

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [LoginPage],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    // Le panneau de démonstration est chargé à la demande (@defer) : sa compilation est asynchrone.
    await TestBed.compileComponents();
    http = TestBed.inject(HttpTestingController);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(LoginPage);
    root = fixture.nativeElement;
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it("n'envoie rien tant que les champs sont invalides", async () => {
    await submit();
    http.expectNone('/api/auth/login');
    expect(root.textContent).toContain("L'adresse e-mail est obligatoire.");
    expect(root.textContent).toContain('Le mot de passe est obligatoire.');

    type('login-email', 'amina@univ');
    await submit();
    http.expectNone('/api/auth/login');
    expect(root.textContent).toContain("L'adresse e-mail n'est pas valide");
  });

  it("ouvre la session et va à l'accueil du rôle", async () => {
    type('login-email', ' amina.manga@univ.test ');
    type('login-password', 'Motdepasse2026!');
    await submit();

    const request = http.expectOne('/api/auth/login');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({
      email: 'amina.manga@univ.test',
      password: 'Motdepasse2026!',
    });
    request.flush(authResponse({ email: 'amina.manga@univ.test', name: 'Amina MANGA' }));
    await fixture.whenStable();

    const session = TestBed.inject(SessionService);
    expect(session.isActive()).toBe(true);
    expect(session.displayName()).toBe('Amina MANGA');
    expect(navigate).toHaveBeenCalledWith('/etudiant');
  });

  it('retourne à la page demandée avant la session expirée, jamais vers un autre site', async () => {
    fixture.componentRef.setInput('expiree', '1');
    fixture.componentRef.setInput('retour', '/etudiant/paiements');
    await fixture.whenStable();
    expect(root.querySelector('[data-testid="session-expired"]')).not.toBeNull();

    type('login-email', 'amina.manga@univ.test');
    type('login-password', 'Motdepasse2026!');
    await submit();
    http.expectOne('/api/auth/login').flush(authResponse({ email: 'amina.manga@univ.test' }));
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith('/etudiant/paiements');

    fixture.componentRef.setInput('retour', '//pirate.example');
    TestBed.inject(SessionService).end();
    type('login-password', 'Motdepasse2026!');
    await submit();
    http.expectOne('/api/auth/login').flush(authResponse({ email: 'amina.manga@univ.test' }));
    await fixture.whenStable();
    expect(navigate).toHaveBeenLastCalledWith('/etudiant');
  });

  it('401 : message générique du serveur, mot de passe vidé, adresse conservée', async () => {
    type('login-email', 'amina.manga@univ.test');
    type('login-password', 'mauvais');
    await submit();
    http
      .expectOne('/api/auth/login')
      .flush(problem(401, 'BAD_CREDENTIALS', 'Adresse e-mail ou mot de passe incorrect.'), {
        status: 401,
        statusText: 'Unauthorized',
      });
    await fixture.whenStable();

    const alert = root.querySelector('[data-testid="login-error"]');
    expect(alert?.getAttribute('role')).toBe('alert');
    expect(alert?.textContent).toContain('Adresse e-mail ou mot de passe incorrect.');
    expect(root.querySelector<HTMLInputElement>('[data-testid="login-password"]')!.value).toBe('');
    expect(root.querySelector<HTMLInputElement>('[data-testid="login-email"]')!.value).toBe(
      'amina.manga@univ.test',
    );
    expect(TestBed.inject(SessionService).isActive()).toBe(false);
  });

  it('422 : erreurs du serveur sous les champs', async () => {
    type('login-email', 'amina.manga@univ.test');
    type('login-password', 'x');
    await submit();
    http
      .expectOne('/api/auth/login')
      .flush(
        problem(422, 'VALIDATION_ERROR', 'Certains champs sont invalides.', [
          { field: 'email', message: "L'adresse e-mail est inconnue du serveur." },
        ]),
        { status: 422, statusText: 'Unprocessable' },
      );
    await fixture.whenStable();
    expect(root.textContent).toContain("L'adresse e-mail est inconnue du serveur.");
    expect(root.querySelector('[data-testid="login-error"]')).toBeNull();
  });

  it('503 : message du service et référence à communiquer', async () => {
    type('login-email', 'amina.manga@univ.test');
    type('login-password', 'Motdepasse2026!');
    await submit();
    http
      .expectOne('/api/auth/login')
      .flush(
        problem(
          503,
          'SERVICE_UNAVAILABLE',
          'Le service Authentification est momentanément indisponible.',
        ),
        {
          status: 503,
          statusText: 'Unavailable',
        },
      );
    await fixture.whenStable();
    const alert = root.querySelector('[data-testid="login-error"]')!;
    expect(alert.textContent).toContain(
      'Le service Authentification est momentanément indisponible.',
    );
    expect(alert.textContent).toContain('req-test');
  });

  it("un double clic n'envoie qu'une requête", async () => {
    type('login-email', 'amina.manga@univ.test');
    type('login-password', 'Motdepasse2026!');
    fixture.componentInstance.submit();
    fixture.componentInstance.submit();
    expect(http.match('/api/auth/login').length).toBe(1);
  });
});
