import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { AuthResponse, jwtAlgorithm } from '../../../core/auth/auth-api';
import { authResponse } from '../../../core/auth/auth-testing';
import { SessionService } from '../../../core/auth/session.service';
import { DEMO_ACCOUNTS_PASSWORD, DemoSignIn, isRealDemoLogin } from './demo-sign-in';

/** Réponse du serveur simulé : l'exemple du contrat, toujours le compte étudiant, signé en HS256. */
const PRISM_EXAMPLE: AuthResponse = {
  accessToken:
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiI1YjFlOGM2Mi0zZjRhLTRkMmItOWMxZS03YTZiNWM0ZDNlMmYiLCJlbWFpbCI6ImFtaW5hLm1hbmdhQHVuaXYudGVzdCIsInJvbGUiOiJTVFVERU5UIn0.signature',
  tokenType: 'Bearer',
  expiresIn: 900,
  role: 'STUDENT',
  userId: '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f',
};

describe('isRealDemoLogin', () => {
  it('accepte un jeton RS256 du rôle demandé (service Authentification)', () => {
    const response = authResponse({ email: 'admin@univ.test', role: 'ADMIN' }, { role: 'ADMIN' });
    expect(jwtAlgorithm(response.accessToken)).toBe('RS256');
    expect(isRealDemoLogin(response, 'ADMIN')).toBe(true);
  });

  it("refuse l'exemple HS256 du serveur simulé, même pour le rôle étudiant", () => {
    expect(isRealDemoLogin(PRISM_EXAMPLE, 'STUDENT')).toBe(false);
  });

  it("refuse un jeton RS256 d'un autre rôle", () => {
    expect(isRealDemoLogin(authResponse({ role: 'STUDENT' }), 'ADMIN')).toBe(false);
  });
});

describe('DemoSignIn', () => {
  let fixture: ComponentFixture<DemoSignIn>;
  let http: HttpTestingController;
  let session: SessionService;
  let navigate: ReturnType<typeof vi.spyOn>;

  const click = (role: string) =>
    fixture.nativeElement.querySelector(`[data-testid="demo-login-${role}"]`).click();

  beforeEach(async () => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [DemoSignIn],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
    session = TestBed.inject(SessionService);
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(DemoSignIn);
    await fixture.whenStable();
  });

  afterEach(() => http.verify());

  it('pile réelle : se connecte au compte de démonstration et garde le vrai jeton', async () => {
    click('ADMIN');
    const request = http.expectOne('/api/auth/login');
    expect(request.request.body).toEqual({
      email: 'admin@univ.test',
      password: DEMO_ACCOUNTS_PASSWORD,
    });
    const real = authResponse(
      { email: 'admin@univ.test', name: 'Administrateur PLATEFORME', role: 'ADMIN' },
      {
        role: 'ADMIN',
        userId: '8f7e6d5c-4b3a-4291-a08f-7e6d5c4b3a29',
      },
    );
    request.flush(real);

    await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(session.session()?.accessToken).toBe(real.accessToken);
    expect(session.session()?.displayName).toBe('Administrateur PLATEFORME');
  });

  it('serveur simulé : garde le jeton HS256 de développement du rôle choisi', async () => {
    click('FINANCE_AGENT');
    http.expectOne('/api/auth/login').flush(PRISM_EXAMPLE);

    await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
    const current = session.session()!;
    expect(current.role).toBe('FINANCE_AGENT');
    expect(jwtAlgorithm(current.accessToken)).toBe('HS256');
  });

  it('service Authentification injoignable : session de développement quand même', async () => {
    click('STUDENT');
    http
      .expectOne('/api/auth/login')
      .flush(null, { status: 503, statusText: 'Service Unavailable' });

    await vi.waitFor(() => expect(navigate).toHaveBeenCalled());
    expect(session.session()?.role).toBe('STUDENT');
    expect(jwtAlgorithm(session.session()!.accessToken)).toBe('HS256');
  });
});
