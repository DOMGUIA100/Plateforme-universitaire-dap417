import { Page } from '@playwright/test';

import { breakApi, expect, test, unavailable } from './support/fixtures';

/** Dossier de sortie : docs/captures/1280 ou docs/captures/360 selon le projet. */
function file(page: Page, name: string): string {
  const width = page.viewportSize()?.width ?? 0;
  return `../../docs/captures/${width}/${name}.png`;
}

/** Écran stable : données chargées, police d'icônes prête, pas d'animation en cours. */
async function shoot(page: Page, name: string, ready: string): Promise<void> {
  await expect(page.locator('body')).toContainText(ready);
  await expect(page.getByTestId('state-loading')).toHaveCount(0);
  await page.evaluate(async () => {
    await document.fonts.load('24px "Material Symbols Outlined"', 'home');
    await document.fonts.ready;
  });
  await page.waitForTimeout(400);
  // Le contenu défile dans le shell, pas dans la page : on agrandit la fenêtre à sa hauteur.
  const viewport = page.viewportSize()!;
  const height = await page.evaluate(() => {
    const content = document.querySelector('.mat-drawer-content');
    const toolbar = document.querySelector('mat-toolbar');
    return content ? content.scrollHeight + (toolbar?.clientHeight ?? 0) : document.body.scrollHeight;
  });
  await page.setViewportSize({ width: viewport.width, height: Math.max(viewport.height, height) });
  await page.waitForTimeout(300);
  await page.screenshot({ path: file(page, name), animations: 'disabled' });
  await page.setViewportSize(viewport);
}

test.describe('Captures des écrans', () => {
  test('connexion', async ({ page, login }) => {
    await login.open();
    await shoot(page, '01-connexion', 'Connexion de démonstration');
  });

  test('étudiant', async ({ page, signIn, dashboard, notifications }) => {
    await signIn('STUDENT');
    await shoot(page, '02-tableau-de-bord', 'Master 1 Informatique');

    const restore = await breakApi(page, '/api/payments', (route) =>
      route.fulfill(unavailable('des paiements')),
    );
    await dashboard.open();
    await expect(dashboard.payments().error()).toBeVisible();
    await shoot(page, '03-tableau-de-bord-paiements-en-panne', 'Master 1 Informatique');
    await restore();

    await notifications.open();
    await shoot(page, '04-notifications', 'Inscription validée');
  });

  test('menu sur téléphone', async ({ page, signIn, shell, isMobile }) => {
    test.skip(!isMobile, 'menu replié : téléphone uniquement');
    await signIn('STUDENT');
    await expect(page.locator('body')).toContainText('Master 1 Informatique');
    await shell.menuToggle().click();
    await expect(shell.navigation()).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: file(page, '05-menu-telephone'), animations: 'disabled' });
  });

  test('administration', async ({ page, signIn, accounts, health }) => {
    await signIn('ADMIN');
    await accounts.open();
    await shoot(page, '06-comptes-et-roles', 'amina.manga@univ.test');

    await accounts.editRoleButton('Amina MANGA').click();
    await expect(accounts.dialog()).toBeVisible();
    await page.waitForTimeout(400);
    await page.screenshot({ path: file(page, '07-changement-de-role'), animations: 'disabled' });
    await page.keyboard.press('Escape');

    await health.open();
    await shoot(page, '08-sante-des-services', 'Paiements');

    await page.goto('/composants');
    await shoot(page, '09-catalogue-des-composants', 'Pièces justificatives');
  });

  test('accès refusé', async ({ page, signIn }) => {
    await signIn('STUDENT');
    await page.goto('/admin/comptes');
    await shoot(page, '10-acces-refuse', 'Accès refusé');
  });
});
