import { breakApi, expect, test, unavailable } from './support/fixtures';

test.describe('Administration', () => {
  test.beforeEach(async ({ signIn }) => {
    await signIn('ADMIN');
  });

  test('la liste des comptes affiche nom, e-mail et rôle', async ({ page, accounts }) => {
    await accounts.open();
    await expect(page.getByRole('table', { name: 'Comptes utilisateurs' })).toBeVisible();
    await expect(page.getByRole('row').filter({ hasText: 'amina.manga@univ.test' })).toContainText(
      'Étudiant',
    );
  });

  test('changer le rôle envoie le nouveau rôle et confirme', async ({ page, accounts }) => {
    await accounts.open();
    await accounts.editRoleButton('Amina MANGA').click();
    await expect(accounts.dialog()).toContainText('Rôle actuel : Étudiant');

    const patch = page.waitForRequest(
      (r) => r.method() === 'PATCH' && /\/api\/auth\/users\/[^/]+\/role$/.test(r.url()),
    );
    await accounts.chooseRole('Agent financier');
    expect((await patch).postDataJSON()).toEqual({ role: 'FINANCE_AGENT' });
    await expect(page.getByText('Amina MANGA est maintenant : Agent financier.')).toBeVisible();
  });

  test('la recherche part après la frappe, avec le texte saisi', async ({ page, accounts }) => {
    await accounts.open();
    await expect(page.getByRole('table', { name: 'Comptes utilisateurs' })).toBeVisible();
    const request = page.waitForRequest((r) => r.url().includes('/api/auth/users?') && r.url().includes('q=manga'));
    await accounts.search().fill('manga');
    await request;
  });

  test('santé des services : un service arrêté est signalé', async ({ health }) => {
    await health.open();
    await expect(health.services().first()).toBeVisible();
    await expect(health.service('DOWN')).toContainText('Paiements');
    await expect(health.service('DOWN')).toContainText('Pas de réponse');
    await expect(health.summary()).toContainText('indisponible');
  });

  test('santé des services : la Gateway elle-même ne répond pas', async ({ page, health }) => {
    const restore = await breakApi(page, '/api/admin/services/health', (route) =>
      route.fulfill(unavailable('de supervision')),
    );
    await health.open();
    await expect(page.getByTestId('state-error')).toContainText('Service indisponible');
    await restore();
    await page.getByTestId('retry').click();
    await expect(health.services().first()).toBeVisible();
  });
});
