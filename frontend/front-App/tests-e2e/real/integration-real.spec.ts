import { expect, test } from '@playwright/test';

/**
 * Intégration de bout en bout (lot M1, étape 5) sur la pile infra/integration/start.ps1 :
 * interface -> Gateway -> Authentification (RS256) + Étudiants et Inscriptions (M2, vérification par JWKS).
 * Un seul jeton, obtenu à la création du compte, sert à tous les services.
 * Paiements et Notifications ne sont pas encore livrés : leurs cartes affichent une erreur, les autres restent utilisables (N6).
 */
test('étudiant : le jeton de connexion est accepté par les services de M2 à travers la Gateway', async ({ page }) => {
  await page.goto('/inscription');
  await page.getByLabel('Prénom').fill('Amina');
  await page.getByLabel('Nom', { exact: true }).fill('MANGA');
  await page.getByLabel('Adresse e-mail').fill(`integration-${Date.now()}@univ.test`);
  await page.getByLabel('Mot de passe', { exact: true }).fill('Motdepasse2026!');
  await page.getByLabel('Confirmer le mot de passe').fill('Motdepasse2026!');
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page).toHaveURL(/\/etudiant$/);

  // Inscriptions (M2) répond avec le jeton RS256 : aucune demande pour ce nouveau compte.
  const enrollmentCard = page.getByTestId('card-enrollment');
  await expect(enrollmentCard).toContainText("Aucune demande d'inscription");
  // Paiements n'est pas déployé : 503 de la Gateway, seule sa carte est en erreur.
  await expect(page.getByTestId('card-payments').getByRole('button', { name: 'Réessayer' })).toBeVisible();

  // Le même jeton crée le profil (Étudiants) puis la demande (Inscriptions), toujours à travers la Gateway.
  const token = await page.evaluate(() => JSON.parse(sessionStorage.getItem('dap417.session') ?? '{}').accessToken);
  const headers = { Authorization: `Bearer ${token}` };
  const profile = await page.request.post('/api/students/profile', {
    headers,
    data: {
      firstName: 'Amina',
      lastName: 'MANGA',
      birthDate: '2004-03-12',
      phone: '+237 6 90 00 00 00',
      address: 'Bonamoussadi, Douala',
    },
  });
  expect(profile.status()).toBe(201);
  const enrollment = await page.request.post('/api/enrollments', {
    headers,
    data: { formationId: '11111111-1111-4111-8111-111111111111', academicYear: '2026-2027', type: 'INSCRIPTION' },
  });
  expect(enrollment.status()).toBe(201);

  // RG1/RG2 : sans pièces, la demande est INCOMPLET ; l'écran l'affiche après rechargement.
  await page.reload();
  await expect(enrollmentCard).toContainText('Informatique — Licence 3');
  await expect(enrollmentCard).toContainText('Incomplet');
});

test('agent des inscriptions (connexion de démonstration) : la liste des demandes vient du vrai service', async ({
  page,
}) => {
  await page.goto('/connexion');
  await page.getByTestId('demo-login-INSCRIPTION_AGENT').click();
  await expect(page).toHaveURL(/\/agent\/inscriptions$/);
  // Vrai jeton RS256 du compte de démonstration : nom réel, et le service ne répond pas 401.
  const token: string = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('dap417.session') ?? '{}').accessToken,
  );
  const alg = await page.evaluate(
    (jwt) => JSON.parse(atob(jwt.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).alg,
    token,
  );
  expect(alg).toBe('RS256');
  const list = await page.request.get('/api/enrollments?page=0&size=5', { headers: { Authorization: `Bearer ${token}` } });
  expect(list.status()).toBe(200);
});
