import { TestBed } from '@angular/core/testing';

import { PasswordStrength, passwordChecks, passwordStrength } from './password-strength';

describe('PasswordStrength', () => {
  it('évalue la robustesse', () => {
    expect(passwordStrength('')).toBe('vide');
    expect(passwordStrength('court1!')).toBe('faible');
    expect(passwordStrength('motdepasse2026!')).toBe('faible');
    expect(passwordStrength('abcdefgh')).toBe('faible');
    expect(passwordStrength('abcdefg1')).toBe('moyen');
    expect(passwordStrength('Kribi-Plage-2026')).toBe('robuste');
  });

  it('coche les règles respectées', () => {
    expect(passwordChecks('Abcdefg1').map((c) => c.ok)).toEqual([true, true, true, false]);
    expect(passwordChecks('é!').map((c) => c.ok)).toEqual([false, false, false, true]);
  });

  it('affiche la jauge et les règles pour la saisie en cours', async () => {
    const fixture = TestBed.createComponent(PasswordStrength);
    fixture.componentRef.setInput('value', 'Kribi-Plage-2026');
    await fixture.whenStable();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('[data-testid="password-verdict"]')?.textContent).toContain(
      'robuste',
    );
    expect(root.querySelectorAll('[data-testid="password-rule"].ok').length).toBe(4);
  });
});
