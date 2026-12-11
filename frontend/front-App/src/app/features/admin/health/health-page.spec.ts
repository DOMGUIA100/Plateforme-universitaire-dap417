import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { HealthPage, ServiceHealth, healthSummary } from './health-page';

const service = (name: string, status: ServiceHealth['status']): ServiceHealth => ({
  name,
  label: name,
  status,
  latencyMs: status === 'UP' ? 12 : null,
});

describe('healthSummary', () => {
  it('résume l’état des services', () => {
    expect(healthSummary([service('a', 'UP'), service('b', 'UP')])).toBe(
      'Les 2 services sont disponibles.',
    );
    expect(healthSummary([service('a', 'UP'), service('b', 'DOWN')])).toBe(
      '1 service sur 2 indisponible ou non vérifié.',
    );
  });
});

describe('HealthPage', () => {
  it('affiche chaque service avec son état', async () => {
    TestBed.configureTestingModule({
      imports: [HealthPage],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(HealthPage);
    TestBed.tick();
    http.expectOne('/api/admin/services/health').flush({
      checkedAt: '2026-12-06T10:00:00Z',
      services: [service('auth-service', 'UP'), service('payment-service', 'DOWN')],
    });
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-testid="service"]').length).toBe(2);
    expect(root.querySelector('[data-status="DOWN"]')?.textContent).toContain('Pas de réponse');
    expect(root.querySelector('[data-testid="health-summary"]')?.textContent).toContain(
      '1 service sur 2',
    );
    http.verify();
  });
});
