import { expect, test } from './support/fixtures';
import { Role } from './support/pages';

/** F02 : chaque écran tient dans la largeur de l'appareil, sans défilement horizontal. */
const SCREENS: { role: Role; path: string; ready: string }[] = [
  { role: 'STUDENT', path: '/etudiant', ready: 'Master 1 Informatique' },
  { role: 'STUDENT', path: '/etudiant/notifications', ready: 'Inscription validée' },
  { role: 'ADMIN', path: '/admin/comptes', ready: 'amina.manga@univ.test' },
  { role: 'ADMIN', path: '/admin/sante', ready: 'Paiements' },
];

test.describe('F02 — affichage adaptatif', () => {
  for (const screen of SCREENS) {
    test(`pas de défilement horizontal sur ${screen.path}`, async ({ page, signIn }) => {
      await signIn(screen.role);
      await page.goto(screen.path);
      await expect(page.getByRole('main')).toContainText(screen.ready);

      const overflow = await page.evaluate(() => ({
        scroll: document.documentElement.scrollWidth,
        client: document.documentElement.clientWidth,
      }));
      expect(overflow.scroll, `largeur du contenu ${overflow.scroll}px > écran ${overflow.client}px`).toBeLessThanOrEqual(
        overflow.client,
      );
    });
  }

  test('le menu est fixe sur ordinateur et replié sur téléphone', async ({ page, signIn, shell, isMobile }) => {
    await signIn('STUDENT');
    if (isMobile) {
      await expect(shell.menuToggle()).toBeVisible();
      await expect(shell.navigation()).toBeHidden();
      await shell.menuToggle().click();
      await expect(shell.navigation()).toBeVisible();
      await shell.navigation().getByRole('link', { name: 'Notifications', exact: true }).click();
      await expect(page).toHaveURL(/\/etudiant\/notifications$/);
      await expect(shell.navigation()).toBeHidden();
    } else {
      await expect(shell.menuToggle()).toHaveCount(0);
      await expect(shell.navigation()).toBeVisible();
    }
  });

  test('le lien d’évitement mène au contenu au clavier', async ({ page, signIn, isMobile }) => {
    test.skip(isMobile, 'navigation au clavier : vérifiée sur ordinateur');
    await signIn('STUDENT');
    await page.keyboard.press('Tab');
    const skip = page.getByRole('link', { name: 'Aller au contenu' });
    await expect(skip).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#contenu')).toBeFocused();
  });
});
