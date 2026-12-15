import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { SLOW_AFTER_MS, SlowRequests, SlowService, slowRequestsInterceptor } from './slow-service';

describe('SlowService', () => {
  let http: HttpTestingController;
  let client: HttpClient;

  beforeEach(() => {
    vi.useFakeTimers();
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([slowRequestsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    http = TestBed.inject(HttpTestingController);
    client = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    http.verify();
    vi.useRealTimers();
  });

  function banner(): string {
    const fixture = TestBed.createComponent(SlowService);
    fixture.detectChanges();
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('ne dit rien pour une requête rapide', async () => {
    client.get('/api/formations').subscribe();
    await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS - 100);
    http.expectOne('/api/formations').flush([]);
    await vi.advanceTimersByTimeAsync(500);
    expect(TestBed.inject(SlowRequests).active()).toBe(false);
    expect(banner()).toBe('');
  });

  it('prévient pour un chargement lent, puis se retire à la réponse', async () => {
    client.get('/api/formations').subscribe();
    await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS);
    expect(banner()).toContain('Le chargement continue');
    http.expectOne('/api/formations').flush([]);
    expect(TestBed.inject(SlowRequests).active()).toBe(false);
  });

  it('pour un envoi lent, demande de ne pas cliquer une seconde fois', async () => {
    client.post('/api/payments', {}).subscribe({ error: () => undefined });
    await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS);
    expect(banner()).toContain('ne cliquez pas une seconde fois');
    // Une erreur termine aussi la requête : le bandeau disparaît.
    http.expectOne('/api/payments').flush(null, { status: 503, statusText: 'Unavailable' });
    expect(TestBed.inject(SlowRequests).active()).toBe(false);
  });

  it('ignore les fichiers hors API (icônes, traductions)', async () => {
    client.get('/assets/logo.svg').subscribe();
    await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS * 2);
    expect(TestBed.inject(SlowRequests).active()).toBe(false);
    http.expectOne('/assets/logo.svg').flush('');
  });

  it('une requête abandonnée (changement de page) ne laisse pas le bandeau affiché', async () => {
    const subscription = client.get('/api/payments/my').subscribe();
    await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS);
    expect(TestBed.inject(SlowRequests).active()).toBe(true);
    subscription.unsubscribe();
    expect(TestBed.inject(SlowRequests).active()).toBe(false);
    http.match('/api/payments/my');
  });
});
