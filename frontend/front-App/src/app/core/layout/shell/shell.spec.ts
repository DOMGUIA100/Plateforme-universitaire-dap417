import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';

import { demoSession } from '../../auth/demo-session';
import { SessionService } from '../../auth/session.service';
import { Shell } from './shell';

function linkLabels(root: HTMLElement): string[] {
  return Array.from(root.querySelectorAll('nav a [matListItemTitle] .nav-label')).map(
    (title) => title.textContent?.trim() ?? '',
  );
}

/** Rend le shell en répondant à la requête du compteur de non-lues (étudiant uniquement). */
async function renderShell(unread = 0) {
  const fixture = TestBed.createComponent(Shell);
  TestBed.tick();
  TestBed.inject(HttpTestingController)
    .match('/api/notifications/my/unread-count')
    .forEach((request) => request.flush({ count: unread }));
  await fixture.whenStable();
  return fixture;
}

describe('Shell', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      imports: [Shell],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  it("affiche le menu de l'étudiant et le lien vers ses notifications", async () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    const fixture = await renderShell();
    const root = fixture.nativeElement as HTMLElement;

    const labels = linkLabels(root);
    expect(labels).toContain('Mon dossier');
    expect(labels).not.toContain('Comptes et rôles');
    expect(root.querySelector('[data-testid="notifications-link"]')).not.toBeNull();
    expect(root.querySelector('nav')?.getAttribute('aria-label')).toBe('Navigation principale');
  });

  it("affiche le menu de l'administrateur sans lien de notifications", async () => {
    TestBed.inject(SessionService).start(demoSession('ADMIN'));
    const fixture = await renderShell();
    const root = fixture.nativeElement as HTMLElement;

    expect(linkLabels(root)).toEqual([
      "Demandes d'inscription",
      'Paiements',
      'Alertes financières',
      'Comptes et rôles',
      'Santé des services',
    ]);
    expect(root.querySelector('[data-testid="notifications-link"]')).toBeNull();
    // Écrans pas encore livrés : marqués « Bientôt ».
    expect(root.querySelectorAll('[data-testid="nav-soon"]').length).toBe(2);
  });

  it('propose un lien d’évitement vers le contenu principal', async () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    const fixture = await renderShell();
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
    const fixture = await renderShell();

    (fixture.componentInstance as unknown as { logout(): void }).logout();

    expect(session.isActive()).toBe(false);
    expect(navigate).toHaveBeenCalledWith('/connexion');
  });

  it('affiche le nombre de notifications non lues dans le libellé du lien', async () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    const fixture = await renderShell(3);
    const link = (fixture.nativeElement as HTMLElement).querySelector(
      '[data-testid="notifications-link"]',
    );

    expect(link?.getAttribute('aria-label')).toBe('Notifications, 3 non lues');
    expect(link?.textContent).toContain('3');
  });
});
