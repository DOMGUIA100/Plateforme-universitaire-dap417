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
async function renderShell(unread = 0, documents: unknown[] = [], status: string | null = null) {
  const fixture = TestBed.createComponent(Shell);
  TestBed.tick();
  const http = TestBed.inject(HttpTestingController);
  http
    .match('/api/notifications/my/unread-count')
    .forEach((request) => request.flush({ count: unread }));
  http.match((r) => r.url.endsWith('/documents')).forEach((request) => request.flush(documents));
  http
    .match((r) => r.url === '/api/enrollments/my')
    .forEach((request) =>
      request.flush({
        content: status ? [{ id: 'e1', status }] : [],
        page: { size: 1, number: 0, totalElements: status ? 1 : 0, totalPages: status ? 1 : 0 },
      }),
    );
  // Compteurs des agents (point 18) : rien à traiter.
  http.match('/api/enrollments/stats').forEach((request) => request.flush({ counts: {} }));
  http
    .match((r) => r.url === '/api/payments' || r.url === '/api/payments/alerts')
    .forEach((request) =>
      request.flush({ content: [], page: { size: 1, number: 0, totalElements: 0, totalPages: 0 } }),
    );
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
      'À traiter',
      "Demandes d'inscription",
      'Paiements',
      'Alertes financières',
      'Comptes et rôles',
      'Santé des services',
    ]);
    expect(root.querySelector('[data-testid="notifications-link"]')).toBeNull();
    // Tous les écrans de l'administrateur sont livrés : plus aucun « Bientôt ».
    expect(root.querySelectorAll('[data-testid="nav-soon"]').length).toBe(0);
  });

  it('signale dans le menu les pièces refusées, le dossier à compléter et les notifications non lues', async () => {
    TestBed.inject(SessionService).start(demoSession('STUDENT'));
    const fixture = await renderShell(
      2,
      [
        {
          id: 'd1',
          docType: 'PHOTO',
          complianceStatus: 'NON_CONFORME',
          uploadedAt: '2026-12-01T08:00:00Z',
        },
        {
          id: 'd2',
          docType: 'CNI',
          complianceStatus: 'CONFORME',
          uploadedAt: '2026-12-01T08:00:00Z',
        },
        // Ancienne version refusée puis remplacée : ne compte plus.
        {
          id: 'd3',
          docType: 'BACCALAUREAT',
          complianceStatus: 'NON_CONFORME',
          uploadedAt: '2026-11-01T08:00:00Z',
        },
        {
          id: 'd4',
          docType: 'BACCALAUREAT',
          complianceStatus: 'EN_ATTENTE',
          uploadedAt: '2026-12-02T08:00:00Z',
        },
      ],
      'INCOMPLET',
    );
    const root = fixture.nativeElement as HTMLElement;
    const badge = (label: string) =>
      Array.from(root.querySelectorAll('nav a'))
        .find((a) => a.querySelector('.nav-label')?.textContent?.trim() === label)
        ?.querySelector('[data-testid="nav-badge"]')
        ?.textContent?.trim();

    expect(badge('Mes pièces')).toBe('1 refusée');
    expect(badge('Mon dossier')).toBe('À compléter');
    expect(badge('Notifications')).toBe('2 non lues');
    expect(badge('Tableau de bord')).toBeUndefined();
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
