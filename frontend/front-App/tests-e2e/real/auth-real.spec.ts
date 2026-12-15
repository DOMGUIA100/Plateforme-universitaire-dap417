import { expect, test } from '@playwright/test';

/**
 * Parcours M1 sur la pile réelle (docker compose) : Gateway + service Authentification + PostgreSQL.
 * Les comptes de démonstration sont créés par le service (AUTH_DEMO_ACCOUNTS=true, mot de passe Demo2026!).
 */
declare const process: { env: Record<string, string | undefined> };

const DEMO_PASSWORD = process.env['AUTH_DEMO_PASSWORD'] ?? 'Demo2026!';

test("création d'un compte étudiant puis reconnexion avec ce compte", async ({ page }) => {
  const email = `e2e-${Date.now()}@univ.test`;

  await page.goto('/inscription');
  await page.getByLabel('Prénom').fill('Hélène');
  await page.getByLabel('Nom', { exact: true }).fill('NGO');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill('Motdepasse2026!');
  await page.getByLabel('Confirmer le mot de passe').fill('Motdepasse2026!');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();

  await expect(page).toHaveURL(/\/etudiant$/);
  // Le nom vient du claim « name » du vrai JWT RS256, accents compris.
  await expect(page.getByText('Hélène NGO').first()).toBeVisible();

  await page.getByTestId('user-menu').click();
  await page.getByTestId('logout').click();
  await expect(page).toHaveURL(/\/connexion/);

  // Même adresse : refusée par le vrai service (409).
  await page.goto('/inscription');
  await page.getByLabel('Prénom').fill('Autre');
  await page.getByLabel('Nom', { exact: true }).fill('PERSONNE');
  await page.getByLabel('Adresse e-mail').fill(email.toUpperCase());
  await page.getByLabel('Mot de passe', { exact: true }).fill('Motdepasse2026!');
  await page.getByLabel('Confirmer le mot de passe').fill('Motdepasse2026!');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page.getByText('Un compte existe déjà avec cette adresse e-mail.')).toBeVisible();

  await page.getByRole('link', { name: 'Se connecter avec ce compte' }).click();
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill('Motdepasse2026!');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/etudiant$/);
});

test('mauvais mot de passe : message du vrai service, sans indiquer si le compte existe', async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill('admin@univ.test');
  await page.getByLabel('Mot de passe', { exact: true }).fill('mauvais-mot-de-passe');
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page.getByTestId('login-error')).toContainText('Adresse e-mail ou mot de passe incorrect.');
});

test("l'administrateur se connecte et voit la santé des services à travers la Gateway", async ({ page }) => {
  await page.goto('/connexion');
  await page.getByLabel('Adresse e-mail').fill('admin@univ.test');
  await page.getByLabel('Mot de passe', { exact: true }).fill(DEMO_PASSWORD);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await expect(page).toHaveURL(/\/agent\/inscriptions$/);

  await page.goto('/admin/sante');
  // Les six services sont déployés : UP avec un temps de réponse.
  const services = page.getByTestId('service');
  await expect(services).toHaveCount(6);
  await expect(services.filter({ hasText: 'Authentification' })).toHaveAttribute('data-status', 'UP');
  await expect(services.filter({ hasText: 'Authentification' })).toContainText('Temps de réponse');
  await expect(services.filter({ hasText: 'Paiements' })).toHaveAttribute('data-status', 'UP');
  await expect(services.filter({ hasText: 'Résultats' })).toHaveAttribute('data-status', 'UP');

  // La liste des comptes vient du vrai service (rôle ADMIN vérifié par la Gateway puis par le service).
  await page.goto('/admin/comptes');
  await expect(page.getByText('agent.finances@univ.test')).toBeVisible();
});
