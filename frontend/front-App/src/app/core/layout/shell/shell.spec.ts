import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { demoSession } from '../../auth/demo-session';
import { SessionService } from '../../auth/session.service';
import { Shell } from './shell';

function linkLabels(root: HTMLElement): string[] {
  return Array.from(root.querySelectorAll('nav a [matListItemTitle]')).map(
    (title) => title.textContent?.trim() ?? '',
  );
}

describe('Shell', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({ imports: [Shell], providers: [provideRouter([])] });
  });

  it("affiche le menu de l'étudiant et le lien vers ses notifications", async () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const labels = linkLabels(root);
    expect(labels).toContain('Mon dossier');
    expect(labels).not.toContain('Comptes et rôles');
    expect(root.querySelector('[data-testid="notifications-link"]')).not.toBeNull();
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Navigation principale');
  });

  it("affiche le menu de l'administrateur sans lien de notifications", async () => {
    TestBed.inject(SessionService).start(demoSession('ADMIN'));
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    expect(linkLabels(root)).toEqual([
      "Demandes d'inscription",
      'Paiements',
      'Alertes financières',
      'Comptes et rôles',
      'Santé des services',
    ]);
    expect(root.querySelector('[data-testid="notifications-link"]')).toBeNull();
  });

  it('propose un lien d’évitement vers le contenu principal', async () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();
    const root = fixture.nativeElement as HTMLElement;

    const skip = root.querySelector<HTMLAnchorElement>('.skip-link');
    expect(skip?.getAttribute('href')).toBe('#contenu');
    skip?.click();
    expect(document.activeElement?.id).toBe('contenu');
  });

  it('déconnecte et renvoie vers la page de connexion', async () => {
    const session = TestBed.inject(SessionService);
    session.start(demoSession('STUDENT'));
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(Shell);
    await fixture.whenStable();

    (fixture.componentInstance as unknown as { logout(): void }).logout();

    expect(session.isActive()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/connexion');
  });
});
