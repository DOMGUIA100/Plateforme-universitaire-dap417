import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from '../../../app.routes';
import { testSession } from '../../../core/auth/test-session';
import { SessionService } from '../../../core/auth/session.service';

describe('AccessDeniedPage', () => {
  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
  });

  const text = (harness: RouterTestingHarness) =>
    (harness.routeNativeElement?.textContent ?? '').replace(/\s+/g, ' ');

  it('explique la page refusée, les rôles requis, le rôle actuel et qui contacter', async () => {
    TestBed.inject(SessionService).start(testSession('STUDENT'));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/agent/paiements');

    expect(TestBed.inject(Router).url).toBe('/acces-refuse');
    const content = text(harness);
    expect(content).toContain(
      'La page « Paiements » est réservée aux profils : Agent financier, Administrateur.',
    );
    expect(content).toContain('Vous êtes connecté en tant que Étudiant');
    expect(content).toContain("l'administrateur de la plateforme");
    expect(
      harness.routeNativeElement
        ?.querySelector('[data-testid="denied-home"]')
        ?.getAttribute('href'),
    ).toBe('/etudiant');
  }, 20_000);

  it("renvoie un agent vers la scolarité pour une page d'étudiant", async () => {
    TestBed.inject(SessionService).start(testSession('FINANCE_AGENT'));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/etudiant/paiements');
    const content = text(harness);
    expect(content).toContain('réservée au profil : Étudiant');
    expect(content).toContain('service de la scolarité');
    expect(
      harness.routeNativeElement
        ?.querySelector('[data-testid="denied-home"]')
        ?.getAttribute('href'),
    ).toBe('/agent/paiements');
  }, 20_000);

  it('reste compréhensible quand la page est rechargée (contexte perdu)', async () => {
    TestBed.inject(SessionService).start(testSession('STUDENT'));
    history.replaceState(null, '');
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/acces-refuse');
    const content = text(harness);
    expect(content).toContain("Votre profil ne permet pas d'ouvrir cette page.");
    expect(content).toContain('Retour à mon espace');
  });

  it('propose de se connecter sans session', async () => {
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/acces-refuse');
    expect(text(harness)).toContain('Se connecter');
    expect(harness.routeNativeElement?.querySelector('[data-testid="denied-switch"]')).toBeNull();
  });

  it('« Changer de compte » ferme la session et revient ensuite à la page demandée', async () => {
    const session = TestBed.inject(SessionService);
    session.start(testSession('STUDENT'));
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/admin/comptes');
    harness
      .routeNativeElement!.querySelector<HTMLButtonElement>('[data-testid="denied-switch"]')!
      .click();
    await harness.fixture.whenStable();
    expect(session.session()).toBeNull();
    const router = TestBed.inject(Router);
    expect(router.url).toBe('/connexion?retour=%2Fadmin%2Fcomptes');
  }, 20_000);
});
