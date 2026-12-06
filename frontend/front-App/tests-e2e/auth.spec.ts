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

  test('la déconnexion efface la session', async ({ page, signIn, shell }) => {
    await signIn('STUDENT');
    await shell.logout();
    await expect(page).toHaveURL(/\/connexion$/);
    await page.goto('/etudiant');
    await expect(page).toHaveURL(/\/connexion$/);
  });
});
