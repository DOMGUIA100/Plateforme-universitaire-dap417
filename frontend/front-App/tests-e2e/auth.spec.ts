import { expect, test } from './support/fixtures';
import { Role } from './support/pages';

test.describe('Accès et session', () => {
  test('sans session, une page protégée renvoie vers la connexion', async ({ page }) => {
    await page.goto('/etudiant');
    await expect(page).toHaveURL(/\/connexion$/);
  });

  const homes: [Role, RegExp][] = [
    ['STUDENT', /\/etudiant$/],
    ['INSCRIPTION_AGENT', /\/agent\/inscriptions$/],
    ['FINANCE_AGENT', /\/agent\/paiements$/],
    ['ACADEMIC_AGENT', /\/agent\/notes$/],
    ['ADMIN', /\/agent\/inscriptions$/],
  ];
  for (const [role, home] of homes) {
    test(`le rôle ${role} arrive sur sa page d'accueil`, async ({ page, signIn, shell }) => {
      await signIn(role);
      await expect(page).toHaveURL(home);
      await expect(shell.heading()).toBeVisible();
    });
  }

  test("scénario 8 : un étudiant ne peut pas ouvrir l'administration", async ({ page, signIn }) => {
    await signIn('STUDENT');
    await page.goto('/admin/comptes');
    await expect(page).toHaveURL(/\/acces-refuse$/);
    await expect(page.getByRole('heading', { name: 'Accès refusé' })).toBeVisible();
    // La page dit quoi, pour qui, et propose une sortie (amélioration : accès refusé explicite).
    await expect(page.getByTestId('denied-page')).toContainText('Comptes et rôles');
    await expect(page.getByTestId('denied-page')).toContainText('Administrateur');
    await expect(page.getByTestId('denied-role')).toContainText('Étudiant');
    await page.getByTestId('denied-home').click();
    await expect(page).toHaveURL(/\/etudiant$/);
  });

  test('scénario 8 : un 403 du service est affiché sans proposer de réessayer', async ({
    page,
    signIn,
    accounts,
  }) => {
    await page.route('**/api/auth/users**', (route) =>
      route.fulfill({
        status: 403,
        contentType: 'application/problem+json',
        body: JSON.stringify({
          title: 'FORBIDDEN',
          status: 403,
          detail: 'Action réservée aux administrateurs.',
          path: '/api/auth/users',
          correlationId: 'e2e-403',
          errors: [],
        }),
      }),
    );
    await signIn('ADMIN');
    await accounts.open();
    const error = page.getByTestId('state-error');
    await expect(error).toContainText('Accès refusé');
    await expect(error).toContainText('Action réservée aux administrateurs.');
    await expect(page.getByTestId('retry')).toHaveCount(0);
  });

  test('session expirée (401) : retour à la connexion puis à la page demandée', async ({
    page,
    signIn,
    login,
  }) => {
    await signIn('STUDENT');
    await page.route('**/api/enrollments/my**', (route) =>
      route.fulfill({ status: 401, body: '' }),
    );
    await page.goto('/etudiant');

    await expect(page).toHaveURL(/\/connexion\?expiree=1&retour=%2Fetudiant/);
    await expect(login.expiredNotice()).toBeVisible();

    await page.unroute('**/api/enrollments/my**');
    await login.signInAs('STUDENT');
    await expect(page).toHaveURL(/\/etudiant$/);
  });

  test('point 3 : la saisie en cours survit à l’expiration de la session', async ({
    page,
    signIn,
    login,
  }) => {
    await signIn('STUDENT');
    await page.goto('/etudiant/profil');
    await page.getByTestId('contact-edit').click();
    await page.getByTestId('contact-phone').fill('+237 6 99 88 77 66');
    await page.route('**/api/students/me', (route) =>
      route.request().method() === 'GET'
        ? route.fallback()
        : route.fulfill({ status: 401, body: '' }),
    );
    let asked = false;
    page.on('dialog', (dialog) => {
      asked = true;
      void dialog.dismiss();
    });
    await page.getByTestId('contact-save').click();
    // Pas de « Quitter sans enregistrer ? » : la saisie est gardée.
    await expect(page).toHaveURL(/\/connexion\?expiree=1&retour=%2Fetudiant%2Fprofil/);
    expect(asked).toBe(false);

    await page.unroute('**/api/students/me');
    await login.signInAs('STUDENT');
    await expect(page).toHaveURL(/\/etudiant\/profil$/);
    await expect(page.getByTestId('contact-phone')).toHaveValue('+237 6 99 88 77 66');
    await expect(page.getByText('Votre saisie a été conservée')).toBeVisible();
  });

  test('mot de passe oublié : lien demandé, nouveau mot de passe, retour à la connexion', async ({
    page,
  }) => {
    await page.goto('/connexion');
    await page.getByTestId('go-forgot').click();
    await page.getByTestId('forgot-email').fill('amina.manga@univ.test');
    await page.getByTestId('forgot-submit').click();
    await expect(page.getByTestId('forgot-sent')).toContainText(
      'Si un compte existe pour amina.manga@univ.test',
    );

    await page.goto('/mot-de-passe/nouveau?token=jeton-de-test');
    await page.getByTestId('reset-password').fill('Nouveau2026!');
    await page.getByTestId('reset-confirm').fill('Nouveau2026!');
    const reset = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/auth/password/reset'),
    );
    await page.getByTestId('reset-submit').click();
    expect((await reset).postDataJSON()).toEqual({
      token: 'jeton-de-test',
      newPassword: 'Nouveau2026!',
    });
    await expect(page).toHaveURL(/\/connexion\?reinitialise=1$/);
    await expect(page.getByTestId('password-reset-done')).toBeVisible();
  });

  test('changer son mot de passe depuis le menu du compte', async ({ page, signIn }) => {
    await signIn('STUDENT');
    await page.getByTestId('user-menu').click();
    await page.getByTestId('change-password').click();
    await expect(page).toHaveURL(/\/compte\/mot-de-passe$/);
    await page.getByTestId('password-current').fill('Demo2026!');
    await page.getByTestId('password-new').fill('Nouveau2026!');
    await page.getByTestId('password-confirm').fill('Nouveau2026!');
    const change = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/auth/password'),
    );
    await page.getByTestId('password-submit').click();
    expect((await change).postDataJSON()).toEqual({
      currentPassword: 'Demo2026!',
      newPassword: 'Nouveau2026!',
    });
    await expect(page.getByText('Mot de passe changé.')).toBeVisible();
  });

  test('session bientôt expirée : bandeau d’avertissement et « Rester connecté »', async ({
    page,
    signIn,
  }) => {
    await signIn('STUDENT');
    await page.evaluate(() => {
      const key = 'dap417.session';
      const session = JSON.parse(sessionStorage.getItem(key)!);
      sessionStorage.setItem(key, JSON.stringify({ ...session, expiresAt: Date.now() + 60_000 }));
    });
    await page.reload();
    const banner = page.getByTestId('session-expiry');
    await expect(banner).toContainText('Votre session expire dans');
    const refresh = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/auth/refresh'),
    );
    await banner.getByTestId('session-stay').click();
    await refresh;
    await expect(banner).toBeHidden();
  });

  test('la déconnexion efface la session', async ({ page, signIn, shell }) => {
    await signIn('STUDENT');
    await shell.logout();
    await expect(page).toHaveURL(/\/connexion$/);
    await page.goto('/etudiant');
    await expect(page).toHaveURL(/\/connexion$/);
  });
});

test('amélioration 26 : une coupure réseau est signalée, puis le retour de la connexion', async ({
  page,
  context,
}) => {
  await page.goto('/connexion');
  await context.setOffline(true);
  await expect(page.getByTestId('offline-banner')).toContainText('Vous êtes hors connexion');
  await context.setOffline(false);
  await expect(page.getByTestId('online-banner')).toContainText('Connexion rétablie');
  await expect(page.getByTestId('online-banner')).toBeHidden({ timeout: 8000 });
});

test('amélioration 36 : thème sombre et texte agrandi depuis le menu, mémorisés', async ({
  page,
  signIn,
}) => {
  await signIn('STUDENT');
  const background = () => page.evaluate(() => getComputedStyle(document.body).backgroundColor);
  const fontSize = () =>
    page.evaluate(() => parseFloat(getComputedStyle(document.documentElement).fontSize));
  const light = await background();
  const normal = await fontSize();

  await page.getByTestId('user-menu').click();
  await page.getByTestId('theme-dark').click();
  await page.getByTestId('large-text').click();
  await page.keyboard.press('Escape');
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  expect(await background()).not.toBe(light);
  expect(await fontSize()).toBeGreaterThan(normal);

  await page.reload();
  await expect(page.locator('html')).toHaveClass(/theme-dark/);
  await expect(page.locator('html')).toHaveClass(/large-text/);
});

test('service lent : bandeau « patientez », retiré à la réponse', async ({ page, signIn }) => {
  test.setTimeout(60_000);
  await signIn('FINANCE_AGENT');
  await page.route('**/api/payments/alerts**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 9_000));
    await route.continue();
  });
  await page.goto('/agent/alertes');
  const banner = page.getByTestId('slow-banner');
  // Marges larges : sous charge (tests en parallèle), la page peut mettre quelques secondes à démarrer.
  await expect(banner).toContainText("Le service met plus de temps que d'habitude", {
    timeout: 12_000,
  });
  await expect(banner).toContainText('Le chargement continue');
  await expect(banner).toBeHidden({ timeout: 15_000 });
});

test('point 10 : visite guidée proposée une fois aux agents, rouvrable depuis le menu', async ({
  page,
  signIn,
}) => {
  await signIn('FINANCE_AGENT');
  await expect(page.getByTestId('tour-banner')).toBeVisible();
  await page.getByTestId('tour-start').click();
  await expect(page.getByTestId('tour-text')).toBeVisible();
  while (await page.getByTestId('tour-next').isVisible()) {
    await page.getByTestId('tour-next').click();
  }
  await page.getByTestId('tour-finish').click();
  await expect(page.getByTestId('tour-text')).toBeHidden();
  await page.reload();
  await expect(page.getByTestId('user-menu')).toBeVisible();
  await expect(page.getByTestId('tour-banner')).toBeHidden();
  await page.getByTestId('user-menu').click();
  await page.getByTestId('open-tour').click();
  await expect(page.getByTestId('tour-text')).toBeVisible();
  await page.getByTestId('tour-skip').click();
  await expect(page.getByTestId('tour-text')).toBeHidden();
});

test('point 18 : le menu des agents compte ce qui reste à traiter', async ({
  page,
  signIn,
  shell,
}) => {
  await signIn('ADMIN');
  await shell.openMenuIfCollapsed();
  const badgeOf = (label: string) =>
    page.getByRole('link', { name: new RegExp(label) }).getByTestId('nav-badge');
  await expect(badgeOf("Demandes d'inscription")).toContainText(/\d+ à traiter/);
  await expect(badgeOf('Paiements')).toContainText(/\d+ en attente/);
});
