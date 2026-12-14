import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { KeyboardShortcuts, Shortcut, isTyping } from './keyboard-shortcuts';

@Component({
  imports: [KeyboardShortcuts],
  template: `
    <app-keyboard-shortcuts [shortcuts]="shortcuts" />
    <button data-testid="take" (click)="taken = taken + 1">Prendre</button>
    <button data-testid="validate" disabled (click)="validated = true">Valider</button>
    <button data-testid="reject" (click)="rejected = true">Rejeter</button>
    <textarea data-testid="text"></textarea>
  `,
})
class Host {
  taken = 0;
  validated = false;
  rejected = false;
  readonly shortcuts: Shortcut[] = [
    { key: 'p', label: 'Prendre en charge', target: 'take' },
    { key: 'v', label: 'Valider', target: 'validate' },
    { key: 'r', label: 'Rejeter', target: 'reject', confirm: 'Rejeter ?' },
  ];
}

describe('KeyboardShortcuts (amélioration 34)', () => {
  const press = (key: string, target: EventTarget = document.body, init: KeyboardEventInit = {}) =>
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, ...init }));

  afterEach(() => vi.restoreAllMocks());

  async function render() {
    const fixture = TestBed.createComponent(Host);
    document.body.appendChild(fixture.nativeElement);
    await fixture.whenStable();
    return fixture;
  }

  it('déclenche le bouton visé, sauf pendant une saisie, avec Ctrl ou s’il est désactivé', async () => {
    const fixture = await render();
    press('p');
    press('P');
    press('p', document.body, { ctrlKey: true });
    press('p', fixture.nativeElement.querySelector('[data-testid="text"]'));
    press('v');
    expect(fixture.componentInstance.taken).toBe(2);
    expect(fixture.componentInstance.validated).toBe(false);
    fixture.nativeElement.remove();
  });

  it('demande confirmation pour une action lourde', async () => {
    const fixture = await render();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    press('r');
    expect(confirm).toHaveBeenCalledWith('Rejeter ?');
    expect(fixture.componentInstance.rejected).toBe(false);
    confirm.mockReturnValue(true);
    press('r');
    expect(fixture.componentInstance.rejected).toBe(true);
    fixture.nativeElement.remove();
  });

  it('« ? » affiche l’aide, Échap la ferme', async () => {
    const fixture = await render();
    press('?');
    await fixture.whenStable();
    expect(
      fixture.nativeElement.querySelector('[data-testid="shortcuts-help"]')?.textContent,
    ).toContain('Prendre en charge');
    press('Escape');
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[data-testid="shortcuts-help"]')).toBeNull();
    expect(isTyping(document.createElement('input'))).toBe(true);
    fixture.nativeElement.remove();
  });
});
