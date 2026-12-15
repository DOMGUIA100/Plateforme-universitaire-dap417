import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { FormDrafts } from '../forms/drafts';
import { authInterceptor } from './auth.interceptor';
import { demoSession } from './demo-session';
import { SessionService } from './session.service';

describe('authInterceptor', () => {
  let http: HttpClient;
  let backend: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([authInterceptor])),
        provideHttpClientTesting(),
        provideRouter([]),
      ],
    });
    http = TestBed.inject(HttpClient);
    backend = TestBed.inject(HttpTestingController);
  });

  afterEach(() => backend.verify());

  it('ajoute le jeton aux appels /api/ quand une session existe', () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    http.get('/api/enrollments/my').subscribe();
    const request = backend.expectOne('/api/enrollments/my');
    expect(request.request.headers.get('Authorization')).toBe('Bearer demo-student');
    request.flush({});
  });

  it("n'ajoute rien sans session", () => {
    http.get('/api/formations').subscribe();
    const request = backend.expectOne('/api/formations');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush([]);
  });

  it("n'envoie jamais le jeton à un autre domaine", () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    http.get('https://exemple.org/api/x').subscribe();
    const request = backend.expectOne('https://exemple.org/api/x');
    expect(request.request.headers.has('Authorization')).toBe(false);
    request.flush({});
  });

  it('ajoute un identifiant de corrélation différent à chaque appel', () => {
    http.get('/api/formations').subscribe();
    http.get('/api/formations').subscribe();
    const [first, second] = backend.match('/api/formations');
    const id = first.request.headers.get('X-Correlation-Id');
    expect(id).toMatch(/^[0-9a-f-]{36}$/);
    expect(second.request.headers.get('X-Correlation-Id')).not.toBe(id);
    first.flush([]);
    second.flush([]);
  });

  it('termine la session et renvoie vers la connexion sur 401', () => {
    const session = TestBed.inject(SessionService);
    session.start(demoSession('STUDENT'));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    let failed = false;
    http.get('/api/enrollments/my').subscribe({ error: () => (failed = true) });
    backend
      .expectOne('/api/enrollments/my')
      .flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(failed).toBe(true);
    expect(session.session()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/connexion'], expect.anything());
  });

  it('point 3 : sur 401, les saisies en cours sont enregistrées avant la fin de session', () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    const drafts = TestBed.inject(FormDrafts);
    const saved: string[] = [];
    drafts.register(() => saved.push(TestBed.inject(SessionService).session()?.userId ?? 'aucune'));
    http.get('/api/enrollments/my').subscribe({ error: () => undefined });
    backend
      .expectOne('/api/enrollments/my')
      .flush(null, { status: 401, statusText: 'Unauthorized' });
    // Enregistré pendant que la session existait encore (clé propre au compte).
    expect(saved).toEqual([demoSession('STUDENT').userId]);
    expect(drafts.leavingForExpiry()).toBe(true);
  });

  it('laisse la page de connexion traiter un 401 (identifiants incorrects)', () => {
    const session = TestBed.inject(SessionService);
    session.start(demoSession('STUDENT'));
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate');
    http.post('/api/auth/login', {}).subscribe({ error: () => undefined });
    backend.expectOne('/api/auth/login').flush(null, { status: 401, statusText: 'Unauthorized' });

    expect(navigate).not.toHaveBeenCalled();
    expect(session.session()).not.toBeNull();
  });
});
