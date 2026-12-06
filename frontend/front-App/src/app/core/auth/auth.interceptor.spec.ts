import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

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
});
