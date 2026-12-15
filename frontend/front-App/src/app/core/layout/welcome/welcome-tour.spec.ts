import { TestBed } from '@angular/core/testing';

import { ROLES } from '../../auth/role';
import { testSession } from '../../auth/test-session';
import { SessionService } from '../../auth/session.service';
import { TOURS, WelcomeBanner, markTourDone, tourDone } from './welcome-tour';

describe('Visite guidée', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
  });

  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  it('chaque rôle a une visite courte (3 ou 4 écrans) et rédigée', () => {
    for (const role of ROLES) {
      expect(TOURS[role].length, role).toBeGreaterThanOrEqual(3);
      expect(TOURS[role].length, role).toBeLessThanOrEqual(4);
      for (const step of TOURS[role]) {
        expect(step.title.length).toBeGreaterThan(5);
        expect(step.text.length).toBeGreaterThan(30);
      }
    }
  });

  it('mémorise la visite par compte', () => {
    expect(tourDone('u1')).toBe(false);
    markTourDone('u1');
    expect(tourDone('u1')).toBe(true);
    expect(tourDone('u2')).toBe(false);
  });

  it('stockage indisponible (navigation privée) : rien ne bloque et la visite n’est plus proposée', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(tourDone('u1')).toBe(true);
    spy.mockRestore();
    const set = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('denied');
    });
    expect(() => markTourDone('u1')).not.toThrow();
    set.mockRestore();
  });

  async function banner() {
    const fixture = TestBed.createComponent(WelcomeBanner);
    await fixture.whenStable();
    return fixture;
  }

  it('« Plus tard » retire le bandeau, et il ne revient pas', async () => {
    TestBed.inject(SessionService).start(testSession('FINANCE_AGENT'));
    let fixture = await banner();
    const root = () => fixture.nativeElement as HTMLElement;
    expect(root().querySelector('[data-testid="tour-banner"]')).not.toBeNull();
    root().querySelector<HTMLButtonElement>('[data-testid="tour-dismiss"]')!.click();
    await fixture.whenStable();
    expect(root().querySelector('[data-testid="tour-banner"]')).toBeNull();
    fixture = await banner();
    expect(root().querySelector('[data-testid="tour-banner"]')).toBeNull();
  });

  it('pas de bandeau pour l’étudiant, qui a déjà sa carte d’accueil', async () => {
    TestBed.inject(SessionService).start(testSession('STUDENT'));
    const fixture = await banner();
    expect(
      (fixture.nativeElement as HTMLElement).querySelector('[data-testid="tour-banner"]'),
    ).toBeNull();
  });

  it('« Commencer » ouvre la visite du rôle, que l’on parcourt jusqu’au bout', async () => {
    TestBed.inject(SessionService).start(testSession('ACADEMIC_AGENT'));
    const fixture = await banner();
    (fixture.nativeElement as HTMLElement)
      .querySelector<HTMLButtonElement>('[data-testid="tour-start"]')!
      .click();
    await fixture.whenStable();
    const text = () => document.querySelector('[data-testid="tour-text"]')?.textContent ?? '';
    expect(text()).toContain("Recherchez l'étudiant par son nom");
    expect(document.body.textContent).toContain('Écran 1 sur 3');
    document.querySelector<HTMLButtonElement>('[data-testid="tour-next"]')!.click();
    await fixture.whenStable();
    document.querySelector<HTMLButtonElement>('[data-testid="tour-next"]')!.click();
    await fixture.whenStable();
    expect(text()).toContain('Une note publiée ne se modifie plus');
    expect(document.querySelector('[data-testid="tour-next"]')).toBeNull();
    expect(document.querySelector('[data-testid="tour-finish"]')).not.toBeNull();
    expect(tourDone(testSession('ACADEMIC_AGENT').userId)).toBe(true);
  });
});
