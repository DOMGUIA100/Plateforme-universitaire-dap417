import { expect, test } from '@playwright/test';

import { ADMIN, requireAdmin } from './accounts';

/**
 * Production (lot M1, étape 7) : interface servie par Nginx en HTTPS, avec une CSP stricte.
 * Lancer contre infra/prod/deploy.ps1 :
 * REAL_BASE_URL=https://localhost REAL_ADMIN_EMAIL=… REAL_ADMIN_PASSWORD=… npm run e2e:real
 * Ignoré sur la pile de développement (HTTP).
 */
declare const process: { env: Record<string, string | undefined> };

test('HTTPS : aucune violation de la CSP, styles appliqués, connexion de bout en bout', async ({
  page,
  baseURL,
}) => {
  test.skip(!baseURL?.startsWith('https://'), 'production uniquement (HTTPS)');
  const violations: string[] = [];
  page.on('console', (message) => {
    if (/Content Security Policy|Refused to/i.test(message.text())) violations.push(message.text());
  });

  await page.goto('/connexion');
  await expect(page.getByRole('heading', { name: 'Connexion' })).toBeVisible();
  // La feuille de styles globale est chargée (le thème Material définit cette variable).
  const primary = await page.evaluate(() =>
    getComputedStyle(document.documentElement).getPropertyValue('--mat-sys-primary').trim(),
  );
  expect(primary).not.toBe('');
  // Production : jamais de connexion de démonstration.
  await expect(page.getByText('Connexion de démonstration')).toHaveCount(0);

  requireAdmin();
  await page.getByLabel('Adresse e-mail').fill(ADMIN.email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(ADMIN.password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/agent\/inscriptions$/);
  await page.goto('/admin/sante');
  await expect(page.getByTestId('service').filter({ hasText: 'Authentification' })).toHaveAttribute(
    'data-status',
    'UP',
  );

  expect(violations).toEqual([]);
});
