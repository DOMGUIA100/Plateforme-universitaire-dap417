import { TestBed } from '@angular/core/testing';

import { BACK_ONLINE_MS, ConnectionStatus } from './connection-status';

describe('ConnectionStatus', () => {
  afterEach(() => vi.useRealTimers());

  async function render() {
    const fixture = TestBed.createComponent(ConnectionStatus);
    await fixture.whenStable();
    return fixture;
  }

  it('ne montre rien quand le réseau est disponible', async () => {
    const fixture = await render();
    expect(fixture.nativeElement.querySelector('[data-testid="offline-banner"]')).toBeNull();
  });

  it('prévient de la coupure puis confirme le retour de la connexion', async () => {
    const fixture = await render();
    vi.useFakeTimers();
    const root: HTMLElement = fixture.nativeElement;

    window.dispatchEvent(new Event('offline'));
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="offline-banner"]')?.textContent).toContain('hors connexion');

    window.dispatchEvent(new Event('online'));
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="offline-banner"]')).toBeNull();
    expect(root.querySelector('[data-testid="online-banner"]')?.textContent).toContain('Connexion rétablie');

    vi.advanceTimersByTime(BACK_ONLINE_MS);
    fixture.detectChanges();
    expect(root.querySelector('[data-testid="online-banner"]')).toBeNull();
  });
});
