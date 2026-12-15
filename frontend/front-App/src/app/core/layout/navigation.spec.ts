import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from '../../app.routes';
import { testSession } from '../auth/test-session';
import { ROLES } from '../auth/role';
import { SessionService } from '../auth/session.service';
import { NAV_ITEMS, homePathFor, navigationFor } from './navigation';

describe('navigation', () => {
  it("donne un menu non vide à chaque rôle et aucun sans session", () => {
    for (const role of ROLES) {
      expect(navigationFor(role).length).toBeGreaterThan(0);
    }
    expect(navigationFor(null)).toEqual([]);
  });

  it("ouvre l'espace étudiant sur le tableau de bord", () => {
    expect(homePathFor('STUDENT')).toBe('/etudiant');
    expect(homePathFor('ADMIN')).toBe('/agent/inscriptions');
  });

  it("n'a pas deux entrées avec le même chemin pour un même rôle", () => {
    for (const role of ROLES) {
      const paths = navigationFor(role).map((item) => item.path);
      expect(new Set(paths).size).toBe(paths.length);
    }
  });
});

/**
 * Cohérence menu / gardes : pour chaque rôle et chaque entrée de menu,
 * la route s'ouvre si et seulement si le menu de ce rôle l'affiche.
 */
describe('navigation et gardes de route', () => {
  beforeEach(() => {
    sessionStorage.clear();
    // Les écrans ouverts appellent l'API : un faux client HTTP suffit (les réponses ne sont pas testées ici).
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  for (const role of ROLES) {
    it(`respecte les droits du rôle ${role}`, async () => {
      TestBed.inject(SessionService).start(testSession(role));
      const harness = await RouterTestingHarness.create();
      const router = TestBed.inject(Router);

      for (const item of NAV_ITEMS) {
        await harness.navigateByUrl(item.path);
        const allowed = item.roles.includes(role);
        expect(router.url, `${role} → ${item.path}`).toBe(allowed ? item.path : '/acces-refuse');
      }
      // Chaque écran est chargé à la demande (import dynamique) : plus long que le délai par défaut.
    }, 30_000);
  }

  it('renvoie vers la connexion sans session', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/etudiant/dossier');
    expect(TestBed.inject(Router).url).toBe('/connexion');
  });

  it("redirige l'accueil vers la page du rôle", async () => {
    TestBed.inject(SessionService).start(testSession('ACADEMIC_AGENT'));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/');
    expect(TestBed.inject(Router).url).toBe('/agent/notes');
  });
});
