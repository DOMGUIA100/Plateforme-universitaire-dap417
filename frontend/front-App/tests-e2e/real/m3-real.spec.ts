import { expect, test } from '@playwright/test';

import { signInAsAgent } from './accounts';

/**
 * Lot M3 sur la vraie pile (Gateway, Résultats, Notifications) : la scolarité saisit une note en brouillon,
 * l'étudiant ne la voit pas, la scolarité publie, l'étudiant la voit et reçoit la notification (RG4, RG7).
 */
test('résultats : brouillon invisible, publication, note visible et notification', async ({
  page,
  request,
}) => {
  test.setTimeout(120_000);
  const email = `resultats-${Date.now()}@univ.test`;
  const password = 'Motdepasse2026!';
  const ueCode = `E2E${Date.now().toString().slice(-6)}`;
  const logout = async () => {
    await page.getByTestId('user-menu').click();
    await page.getByTestId('logout').click();
    await expect(page).toHaveURL(/\/connexion$/);
  };
  const signInAsStudent = async () => {
    await page.getByLabel('Adresse e-mail').fill(email);
    await page.getByLabel('Mot de passe', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Se connecter' }).click();
    await expect(page).toHaveURL(/\/etudiant$/);
  };

  // Étudiant : compte (son identifiant sert à la saisie de la note)
  await page.goto('/inscription');
  await page.getByLabel('Prénom').fill('Ibrahim');
  await page.getByLabel('Nom', { exact: true }).fill('BELLO');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByLabel('Confirmer le mot de passe').fill(password);
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page).toHaveURL(/\/etudiant$/);
  const userId: string = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('dap417.session') ?? '{}').userId,
  );
  expect(userId).toMatch(/^[0-9a-f-]{36}$/);
  // Résultats vérifie le dossier auprès d'Étudiants : sans profil, la note serait refusée (UNKNOWN_STUDENT).
  const token: string = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('dap417.session') ?? '{}').accessToken,
  );
  const profile = await page.request.post('/api/students/profile', {
    headers: { Authorization: `Bearer ${token}` },
    data: {
      firstName: 'Ibrahim',
      lastName: 'BELLO',
      birthDate: '2003-09-21',
      phone: '+237 6 91 00 00 00',
      address: 'Bonapriso, Douala',
    },
  });
  expect(profile.status()).toBe(201);
  await logout();

  // Scolarité : note en brouillon
  await signInAsAgent(page, request, 'ACADEMIC_AGENT');
  await expect(page).toHaveURL(/\/agent\/notes$/);
  // Recherche par nom dans le service Étudiants (Résultats → Étudiants), puis choix dans la liste.
  await page.getByTestId('student-picker').fill('BELLO');
  await page.getByTestId('student-option').filter({ hasText: 'Ibrahim BELLO' }).first().click();
  await page.getByLabel('Année universitaire').fill('2026-2027');
  await page.getByLabel("Code de l'UE").fill(ueCode);
  await page.getByLabel("Intitulé de l'UE").fill('Parcours de bout en bout');
  await page.getByTestId('grade-input').fill('15,5');
  await page.getByTestId('draft-save').click();
  await expect(page.getByTestId('student-results')).toContainText('Brouillon');
  await logout();

  // Étudiant : rien de visible tant que la note n'est pas publiée (RG4)
  await signInAsStudent();
  await page.goto('/etudiant/resultats');
  await expect(page.getByText('Aucune note publiée pour le moment')).toBeVisible();
  await logout();

  // Scolarité : publication de cette UE seulement
  await signInAsAgent(page, request, 'ACADEMIC_AGENT');
  await expect(page).toHaveURL(/\/agent\/notes$/);
  await page.goto('/agent/publication');
  await page.getByLabel('Année universitaire').fill('2026-2027');
  await page.getByTestId('ue-codes').fill(ueCode);
  await page.getByTestId('publish-start').click();
  await page.getByTestId('publish-confirm-button').click();
  await expect(page.getByTestId('publish-report')).toContainText('1 note(s) publiée(s)');
  await logout();

  // Étudiant : la note est visible, la notification est arrivée (RG7)
  await signInAsStudent();
  await page.goto('/etudiant/resultats');
  await expect(page.getByTestId('result-row')).toContainText(ueCode);
  await expect(page.getByTestId('semester-average')).toContainText('15,5 / 20');
  await expect(async () => {
    await page.goto('/etudiant/notifications');
    await expect(page.getByText('Résultats publiés').first()).toBeVisible({ timeout: 2_000 });
  }).toPass({ timeout: 20_000 });
});
