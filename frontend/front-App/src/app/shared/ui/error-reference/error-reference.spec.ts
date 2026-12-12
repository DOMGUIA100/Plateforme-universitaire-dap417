import { TestBed } from '@angular/core/testing';

import { ErrorReference } from './error-reference';

describe('ErrorReference', () => {
  it('affiche la référence, explique quoi en faire et la copie en un clic', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    const fixture = TestBed.createComponent(ErrorReference);
    fixture.componentRef.setInput('id', 'abc-123');
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelector('[data-testid="error-reference"]')?.textContent).toContain('Référence : abc-123');
    expect(root.textContent).toContain('communiquez cette référence');

    root.querySelector<HTMLButtonElement>('[data-testid="copy-reference"]')!.click();
    await fixture.whenStable();
    expect(writeText).toHaveBeenCalledWith('abc-123');
    expect(root.querySelector('[data-testid="copy-reference"]')?.textContent).toContain('Copiée');
  });
});
