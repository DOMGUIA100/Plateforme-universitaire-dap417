import { Page } from '@playwright/test';

import { expect, test } from './support/fixtures';

/**
 * Pages Connexion et Création de compte (lot M1, cahier §11.1) avec le serveur simulé :
 * `POST /api/auth/login` et `/register` renvoient les exemples du contrat (compte étudiant d'Amina).
 * Les refus du serveur (401, 409, 429) sont injectés dans le navigateur.
 */

function problem(status: number, title: string, detail: string) {
  return {
    status,
    contentType: 'application/problem+json',
    body: JSON.stringify({
      type: 'about:blank',
      title,
      status,
      detail,
      path: '/api/auth',
      correlationId: `e2e-${status}`,
      errors: [],
    }),
  };
}

/** Compte les appels réellement envoyés au serveur. */
function countCalls(page: Page, path: string): () => number {
  let calls = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === path) {
      calls++;
    }
  });
  return () => calls;
}

async function noHorizontalScroll(page: Page): Promise<void> {
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
}

test.describe('Connexion (formulaire)', () => {
  test("connexion réussie : session ouverte et arrivée sur l'accueil du rôle", async ({
    page,
    login,
    shell,
  }) => {
    await login.open();
    await login.signInWith('amina.manga@univ.test', 'Motdepasse2026!');
    await expect(page).toHaveURL(/\/etudiant$/);
    await expect(shell.heading()).toBeVisible();
    await noHorizontalScroll(page);
  });

  test('champs vides : erreurs sous les champs, focus sur le premier, aucun envoi', async ({
    page,
    login,
  }) => {
    const calls = countCalls(page, '/api/auth/login');
    await login.open();
    await login.submitButton().click();
    await expect(page.getByText("L'adresse e-mail est obligatoire.")).toBeVisible();
    await expect(page.getByText('Le mot de passe est obligatoire.')).toBeVisible();
    await expect(login.email()).toBeFocused();
    // Le message est rattaché au champ : un lecteur d'écran le lit avec lui.
    await expect(login.email()).toHaveAccessibleDescription("L'adresse e-mail est obligatoire.");
    expect(calls()).toBe(0);
  });

  test('identifiants refusés (401) : message générique, mot de passe vidé, on reste sur la page', async ({
    page,
    login,
  }) => {
    await page.route('**/api/auth/login', (route) =>
      route.fulfill(problem(401, 'BAD_CREDENTIALS', 'Adresse e-mail ou mot de passe incorrect.')),
    );
    await login.open();
    await login.signInWith('amina.manga@univ.test', 'mauvais-mot-de-passe');
    await expect(login.error()).toHaveText(/Adresse e-mail ou mot de passe incorrect\./);
    await expect(login.error()).toBeFocused();
    await expect(login.password()).toHaveValue('');
    await expect(login.email()).toHaveValue('amina.manga@univ.test');
    await expect(page).toHaveURL(/\/connexion$/);
  });

  test('trop de tentatives (429) : message de la Gateway', async ({ page, login }) => {
    await page.route('**/api/auth/login', (route) =>
      route.fulfill(
        problem(
          429,
          'TOO_MANY_REQUESTS',
          'Trop de demandes en peu de temps. Patientez quelques secondes puis réessayez.',
        ),
      ),
    );
    await login.open();
    await login.signInWith('amina.manga@univ.test', 'Motdepasse2026!');
    await expect(login.error()).toContainText('Patientez quelques secondes');
  });

  test('amélioration 25 : après un 429, le bouton décompte le délai Retry-After', async ({
    page,
    login,
  }) => {
    await page.route('**/api/auth/login', (route) =>
      route.fulfill({
        ...problem(429, 'TOO_MANY_REQUESTS', 'Trop de demandes en peu de temps.'),
        headers: { 'Retry-After': '3', 'Access-Control-Expose-Headers': 'Retry-After' },
      }),
    );
    await login.open();
    await login.signInWith('amina.manga@univ.test', 'Motdepasse2026!');
    const submit = page.getByTestId('login-submit');
    await expect(submit).toBeDisabled();
    await expect(submit).toContainText(/Réessayez dans [1-3] s/);
    await expect(submit).toBeEnabled({ timeout: 6000 });
    await expect(submit).toContainText('Se connecter');
  });

  test('afficher le mot de passe', async ({ page, login }) => {
    await login.open();
    await login.password().fill('Secret2026!');
    await expect(login.password()).toHaveAttribute('type', 'password');
    await page.getByRole('button', { name: 'Afficher le mot de passe' }).click();
    await expect(login.password()).toHaveAttribute('type', 'text');
  });

  test("déjà connecté : la page de connexion renvoie vers l'accueil", async ({ page, signIn }) => {
    await signIn('ADMIN');
    await page.goto('/connexion');
    await expect(page).toHaveURL(/\/agent\/inscriptions$/);
  });
});

test.describe('Création de compte', () => {
  test('compte créé : session étudiante ouverte, message de bienvenue', async ({
    page,
    register,
  }) => {
    await register.open();
    await noHorizontalScroll(page);
    await register.fill({
      firstName: 'Amina',
      lastName: 'MANGA',
      email: 'amina.manga@univ.test',
      password: 'Motdepasse2026!',
    });
    await register.submitButton().click();
    await expect(page).toHaveURL(/\/etudiant$/);
    await expect(page.getByText('Votre compte est créé. Bienvenue !')).toBeVisible();
  });

  test('amélioration 31 : règles du mot de passe cochées pendant la saisie', async ({ page }) => {
    await page.goto('/inscription');
    const verdict = page.getByTestId('password-verdict');
    await page.getByTestId('register-password').fill('abcdefgh');
    await expect(verdict).toContainText('faible');
    await page.getByTestId('register-password').fill('Kribi-Plage-2026');
    await expect(verdict).toContainText('robuste');
    await expect(page.locator('[data-testid="password-rule"].ok')).toHaveCount(4);
  });

  test('règles vérifiées avant envoi : mot de passe court, confirmation différente', async ({
    page,
    register,
  }) => {
    const calls = countCalls(page, '/api/auth/register');
    await register.open();
    await register.fill({
      firstName: 'Amina',
      lastName: 'MANGA',
      email: 'amina@univ',
      password: 'court',
      confirm: 'autre',
    });
    await register.submitButton().click();
    const fieldErrors = page.locator('mat-error');
    await expect(fieldErrors.getByText("L'adresse e-mail n'est pas valide")).toBeVisible();
    await expect(
      fieldErrors.getByText('Le mot de passe doit contenir au moins 8 caractères.'),
    ).toBeVisible();
    await expect(
      fieldErrors.getByText('Les deux mots de passe ne sont pas identiques.'),
    ).toBeVisible();
    // Résumé en tête du formulaire : chaque erreur mène au champ concerné.
    const summary = page.getByTestId('form-error-summary');
    await expect(summary).toContainText('3 informations sont à corriger');
    await summary.getByTestId('form-error-link').first().click();
    await expect(page.getByLabel('Adresse e-mail')).toBeFocused();
    expect(calls()).toBe(0);
  });

  test('adresse déjà utilisée (409) : erreur sous le champ et lien vers la connexion', async ({
    page,
    register,
  }) => {
    await page.route('**/api/auth/register', (route) =>
      route.fulfill(
        problem(409, 'EMAIL_ALREADY_USED', 'Un compte existe déjà avec cette adresse e-mail.'),
      ),
    );
    await register.open();
    await register.fill({
      firstName: 'Amina',
      lastName: 'MANGA',
      email: 'amina.manga@univ.test',
      password: 'Motdepasse2026!',
    });
    await register.submitButton().click();
    await expect(page.getByText('Un compte existe déjà avec cette adresse e-mail.')).toBeVisible();
    await expect(page.getByLabel('Adresse e-mail')).toBeFocused();
    await register.emailTaken().getByRole('link', { name: 'Se connecter avec ce compte' }).click();
    await expect(page).toHaveURL(/\/connexion$/);
  });

  test('passer de la connexion à la création de compte et retour', async ({ page, login }) => {
    await login.open();
    await page.getByRole('link', { name: 'Créer un compte étudiant' }).click();
    await expect(page).toHaveURL(/\/inscription$/);
    await expect(page.getByRole('heading', { name: 'Créer un compte étudiant' })).toBeVisible();
    await page.getByRole('link', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(/\/connexion$/);
  });
});
