import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { HelpPage } from './help-page';

describe('HelpPage', () => {
  it('explique les étapes, les pièces, les statuts et donne un contact', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(HelpPage);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(root.querySelectorAll('[data-testid="help-steps"] li').length).toBe(5);
    expect(root.querySelectorAll('[data-testid="help-documents"] .documents li').length).toBe(4);
    expect(root.querySelector('[data-testid="help-statuses"]')?.textContent).toContain('Une pièce est manquante');
    expect(root.querySelectorAll('[data-testid="help-faq"] details').length).toBeGreaterThan(3);
    expect(root.querySelector('[data-testid="help-contact"] a')?.getAttribute('href')).toMatch(/^mailto:/);
  });
});
