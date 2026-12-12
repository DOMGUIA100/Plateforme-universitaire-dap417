import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { PagePlaceholder } from './page-placeholder';

describe('PagePlaceholder', () => {
  it("explique à l'utilisateur quoi faire en attendant et propose un lien", async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(PagePlaceholder);
    fixture.componentRef.setInput('heading', 'Paiements');
    fixture.componentRef.setInput('message', 'Réglez vos frais à la caisse.');
    fixture.componentRef.setInput('alternative', { label: 'Suivre mon dossier', link: '/etudiant/dossier' });
    await fixture.whenStable();

    const card: HTMLElement = fixture.nativeElement.querySelector('[data-testid="coming-soon"]');
    expect(card.textContent).toContain('Bientôt disponible');
    expect(card.textContent).toContain('Réglez vos frais à la caisse.');
    expect(card.querySelector('a')?.getAttribute('href')).toBe('/etudiant/dossier');
  });
});
