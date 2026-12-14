import { TestBed } from '@angular/core/testing';

import { Cooldown, waitLabel } from './cooldown';
import { parseRetryAfter } from './user-error';

describe('Cooldown (429)', () => {
  afterEach(() => vi.useRealTimers());

  it('décompte seconde par seconde puis se libère', () => {
    vi.useFakeTimers();
    const cooldown = TestBed.runInInjectionContext(() => new Cooldown());
    cooldown.start(3);
    expect(cooldown.remaining()).toBe(3);
    vi.advanceTimersByTime(1000);
    expect(cooldown.remaining()).toBe(2);
    vi.advanceTimersByTime(2000);
    expect(cooldown.remaining()).toBe(0);
    cooldown.start(null);
    expect(cooldown.remaining()).toBe(0);
  });

  it('formule le délai et lit Retry-After', () => {
    expect(waitLabel(42)).toBe('Réessayez dans 42 s');
    expect(waitLabel(65)).toBe('Réessayez dans 1 min 05');
    expect(parseRetryAfter('30')).toBe(30);
    expect(parseRetryAfter('99999')).toBe(3600);
    expect(parseRetryAfter('Wed, 21 Oct 2026 07:28:00 GMT')).toBeNull();
    expect(parseRetryAfter(null)).toBeNull();
  });
});
