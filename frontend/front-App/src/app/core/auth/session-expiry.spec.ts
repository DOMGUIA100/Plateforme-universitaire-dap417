import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { testSession } from './test-session';
import { signDevToken } from './dev-jwt';
import { SessionExpiry } from './session-expiry';
import { SessionService } from './session.service';

describe('SessionExpiry', () => {
  let session: SessionService;
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    session = TestBed.inject(SessionService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => sessionStorage.clear());

  it('reste discret tant que la session a du temps', async () => {
    session.start(testSession('STUDENT'));
    const fixture = TestBed.createComponent(SessionExpiry);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="session-expiry"]')).toBeNull();
  });

  it('prévient 2 minutes avant et prolonge la session sur demande', async () => {
    const now = Date.now();
    session.start({ ...testSession('STUDENT', now), expiresAt: now + 90_000 });
    const fixture = TestBed.createComponent(SessionExpiry);
    fixture.componentInstance.tick(now);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector('[data-testid="session-expiry"]')?.textContent).toContain(
      '1 min 30 s',
    );

    const user = testSession('STUDENT');
    const accessToken = await signDevToken({ ...user, expiresAt: now + 900_000 });
    const stay = fixture.componentInstance.stay();
    const request = http.expectOne('/api/auth/refresh');
    request.flush({
      accessToken,
      tokenType: 'Bearer',
      expiresIn: 900,
      role: 'STUDENT',
      userId: user.userId,
    });
    await stay;
    await fixture.whenStable();
    expect(session.session()!.expiresAt).toBeGreaterThan(now + 800_000);
    expect(root.querySelector('[data-testid="session-expiry"]')).toBeNull();
  });

  it('une session expirée renvoie vers la connexion avec retour à la page en cours', () => {
    const now = Date.now();
    session.start({ ...testSession('STUDENT', now), expiresAt: now - 1 });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(SessionExpiry);
    fixture.componentInstance.tick(now);
    expect(session.session()).toBeNull();
    expect(navigate).toHaveBeenCalledWith(['/connexion'], {
      queryParams: { expiree: 1, retour: '/' },
    });
  });
});
