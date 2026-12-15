import { expect, test, type Page } from '@playwright/test';

import { signInAsAgent } from './accounts';

/**
 * Ligne de la demande dans la file de l'agent, retrouvée par la recherche (matricule) : la file affiche les plus
 * anciennes d'abord, et une base qui a déjà servi aux tests en contient des centaines.
 */
async function queueRow(page: Page, matricule: string) {
  await page.getByTestId('queue-search').fill(matricule);
  const row = page.getByRole('row').filter({ hasText: matricule });
  await expect(row).toHaveCount(1);
  return row;
}

/**
 * Intégration de bout en bout (lot M1, étape 5) sur la pile infra/integration/start.ps1 :
 * interface -> Gateway -> Authentification (RS256) + Étudiants et Inscriptions (M2, vérification par JWKS).
 * Un seul jeton, obtenu à la création du compte, sert à tous les services.
 * Notifications (M1), Paiements et Résultats (M3) sont livrés : Inscriptions interroge le vrai service Paiements, dont
 * l'opérateur est simulé (montants de test du cahier §7.4).
 */
test('étudiant : le jeton de connexion est accepté par les services de M2 à travers la Gateway', async ({
  page,
}) => {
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
  // Paiements (M3) répond avec le même jeton : aucun paiement pour ce nouveau compte.
  await expect(page.getByTestId('card-payments')).toContainText('Aucun paiement');

  // Le même jeton crée le profil (Étudiants) puis la demande (Inscriptions), toujours à travers la Gateway.
  const token = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('dap417.session') ?? '{}').accessToken,
  );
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
    data: {
      formationId: '11111111-1111-4111-8111-111111111111',
      academicYear: '2026-2027',
      type: 'INSCRIPTION',
    },
  });
  expect(enrollment.status()).toBe(201);

  // RG1/RG2 : sans pièces, la demande est INCOMPLET ; l'écran l'affiche après rechargement.
  await page.reload();
  await expect(enrollmentCard).toContainText('Informatique — Licence 3');
  await expect(enrollmentCard).toContainText('Incomplet');
});

test('agent des inscriptions (rôle donné par l’administrateur) : la liste des demandes vient du vrai service', async ({
  page,
  request,
}) => {
  await signInAsAgent(page, request, 'INSCRIPTION_AGENT');
  await expect(page).toHaveURL(/\/agent\/inscriptions$/);
  // Vrai jeton RS256 de l'agent : le service ne répond pas 401.
  const token: string = await page.evaluate(
    () => JSON.parse(sessionStorage.getItem('dap417.session') ?? '{}').accessToken,
  );
  const alg = await page.evaluate(
    (jwt) => JSON.parse(atob(jwt.split('.')[0].replace(/-/g, '+').replace(/_/g, '/'))).alg,
    token,
  );
  expect(alg).toBe('RS256');
  const list = await page.request.get('/api/enrollments?page=0&size=5', {
    headers: { Authorization: `Bearer ${token}` },
  });
  expect(list.status()).toBe(200);
});

// Typage minimal de Buffer (Node), pour ne pas ajouter @types/node au projet.
declare const Buffer: { from(text: string): Uint8Array };

/**
 * Parcours complet d'une inscription (cahier §6, figure 2), uniquement dans l'interface et sur la vraie pile :
 * profil → 4 pièces → demande (INCOMPLET, pièces non vérifiées) → l'agent vérifie les pièces → nouvelle soumission
 * (SOUMIS) → paiement Mobile Money (confirmé par le rappel signé de l'opérateur simulé) → prise en charge → validation.
 */
test("parcours complet : de la création du compte à l'inscription validée", async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const email = `parcours-${Date.now()}@univ.test`;
  const password = 'Motdepasse2026!';
  const logout = async () => {
    await page.getByTestId('user-menu').click();
    await page.getByTestId('logout').click();
    await expect(page).toHaveURL(/\/connexion$/);
  };
  const openRequestAsAgent = async (matricule: string) => {
    await signInAsAgent(page, request, 'INSCRIPTION_AGENT');
    await expect(page).toHaveURL(/\/agent\/inscriptions$/);
    await (await queueRow(page, matricule)).getByTestId('open-enrollment').click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText(matricule);
  };

  // 1. Compte et profil
  await page.goto('/inscription');
  await page.getByLabel('Prénom').fill('Paul');
  await page.getByLabel('Nom', { exact: true }).fill('ESSOMBA');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByLabel('Confirmer le mot de passe').fill(password);
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page).toHaveURL(/\/etudiant$/);

  await page.goto('/etudiant/profil');
  await page.getByLabel('Date de naissance').fill('2003-05-20');
  await page.getByLabel('Téléphone').fill('+237 6 77 00 00 00');
  await page.getByTestId('profile-submit').click();
  const matricule = (await page.getByTestId('matricule').textContent())?.trim() ?? '';
  expect(matricule).toMatch(/^ETU-2026-/);

  // 2. Les 4 pièces
  await page.goto('/etudiant/pieces');
  for (const type of ['CNI', 'BACCALAUREAT', 'RELEVE_NOTES', 'PHOTO']) {
    await page.getByTestId(`file-${type}`).setInputFiles({
      name: `${type.toLowerCase()}.pdf`,
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4\n% piece de test\n'),
    });
    await page.getByTestId('confirm-upload').click();
    await expect(page.locator(`[data-doctype="${type}"]`)).toContainText('En attente');
  }

  // 3. Demande : les 4 pièces sont déposées (en attente de vérification), donc SOUMIS
  await page.goto('/etudiant/inscription');
  await page.getByRole('radio', { name: /Informatique — Licence 3/ }).check();
  await page.getByTestId('enrollment-submit').click();
  await expect(page).toHaveURL(/\/etudiant\/dossier$/);
  await expect(page.getByTestId('dossier-current')).toContainText('Soumis');

  // 3 bis. Paiement des frais (BF8) : Mobile Money, confirmé par l'opérateur simulé en quelques secondes
  await page.goto('/etudiant/paiements');
  await expect(page.getByTestId('pay-button')).toContainText(/Payer 250\s000\sFCFA/);
  await page.getByTestId('pay-button').click();
  await expect(page.getByTestId('payment-confirmed')).toContainText('Frais payés', {
    timeout: 30_000,
  });
  await logout();

  // 4. L'agent prend en charge ; la validation est refusée tant que les pièces ne sont pas vérifiées (RG2)
  await openRequestAsAgent(matricule);
  // Paiements a prévenu Inscriptions : le paiement figure déjà dans l'historique du dossier.
  await expect(page.getByTestId('history-payment')).toContainText("Frais d'inscription payés");
  await page.getByTestId('take').click();
  await expect(page.getByTestId('enrollment-status')).toContainText('En vérification');
  await page.getByTestId('validate').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('decision-error')).toContainText("Vérifiez d'abord chaque pièce");
  await expect(page.getByTestId('enrollment-status')).toContainText('En vérification');

  // 5. L'agent vérifie les 4 pièces puis valide (paiement CONFIRME, RG1)
  for (const type of ['CNI', 'BACCALAUREAT', 'RELEVE_NOTES', 'PHOTO']) {
    const row = page.locator(`[data-testid="review-document"][data-doctype="${type}"]`);
    await row.getByTestId('accept-document').click();
    await expect(row).toContainText('Conforme');
  }
  await page.getByTestId('validate').click();
  await page.getByTestId('confirm-ok').click();
  await expect(page.getByTestId('enrollment-status')).toContainText('Validé');
  // Historique du plus récent au plus ancien : la validation est en tête (RG5).
  await expect(page.getByTestId('history-entry').first()).toContainText('Validé');
});

test('pièce refusée : motif montré à l’étudiant, correction de l’agent, dossier révisé dans la file', async ({
  page,
  request,
}) => {
  test.setTimeout(180_000);
  const email = `revision-${Date.now()}@univ.test`;
  const password = 'Motdepasse2026!';
  const pdf = (name: string) => ({
    name,
    mimeType: 'application/pdf',
    buffer: Buffer.from('%PDF-1.4\n% piece de test\n'),
  });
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
  const refuse = async (type: string, reason: string) => {
    await page
      .locator(`[data-testid="review-document"][data-doctype="${type}"]`)
      .getByTestId('refuse-document')
      .click();
    await page.getByTestId('reason-input').fill(reason);
    await page.getByTestId('reason-confirm').click();
  };

  // Étudiant : compte, profil, 4 pièces, demande (SOUMIS)
  await page.goto('/inscription');
  await page.getByLabel('Prénom').fill('Awa');
  await page.getByLabel('Nom', { exact: true }).fill('NJOYA');
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByLabel('Confirmer le mot de passe').fill(password);
  await page.getByRole('button', { name: 'Créer mon compte' }).click();
  await expect(page).toHaveURL(/\/etudiant$/);
  await page.goto('/etudiant/profil');
  await page.getByLabel('Date de naissance').fill('2004-02-11');
  await page.getByTestId('profile-submit').click();
  const matricule = (await page.getByTestId('matricule').textContent())?.trim() ?? '';
  await page.goto('/etudiant/pieces');
  for (const type of ['CNI', 'BACCALAUREAT', 'RELEVE_NOTES', 'PHOTO']) {
    await page.getByTestId(`file-${type}`).setInputFiles(pdf(`${type.toLowerCase()}.pdf`));
    await page.getByTestId('confirm-upload').click();
    await expect(page.locator(`[data-doctype="${type}"]`)).toContainText('En attente');
  }
  await page.goto('/etudiant/inscription');
  await page.getByRole('radio', { name: /Informatique — Licence 3/ }).check();
  await page.getByTestId('enrollment-submit').click();
  await expect(page.getByTestId('dossier-current')).toContainText('Soumis');
  await logout();

  // Agent : refus par erreur puis acceptation (le dossier redevient Soumis), puis vrai refus de la photo
  await signInAsAgent(page, request, 'INSCRIPTION_AGENT');
  await (await queueRow(page, matricule)).getByTestId('open-enrollment').click();
  await page.getByTestId('take').click();
  await expect(page.getByTestId('enrollment-status')).toContainText('En vérification');
  await refuse('BACCALAUREAT', 'Mauvais document');
  await expect(page.getByTestId('enrollment-status')).toContainText('Incomplet');
  await page
    .locator('[data-testid="review-document"][data-doctype="BACCALAUREAT"]')
    .getByTestId('accept-document')
    .click();
  await expect(page.getByTestId('enrollment-status')).toContainText('Soumis');
  await page.getByTestId('take').click();
  await refuse('PHOTO', 'Photo floue : prenez-la de face, sur fond clair.');
  await expect(page.getByTestId('enrollment-status')).toContainText('Incomplet');
  await logout();

  // Étudiant : motif visible, remplacement depuis « Mon dossier », nouvelle soumission
  await signInAsStudent();
  await page.goto('/etudiant/dossier');
  const photo = page.locator('[data-testid="fix-item"][data-doctype="PHOTO"]');
  await expect(photo.getByTestId('fix-reason')).toContainText(
    'Photo floue : prenez-la de face, sur fond clair.',
  );
  await expect(page.getByTestId('fix-item')).toHaveCount(1);
  await expect(page.getByTestId('resubmit')).toBeDisabled();
  await page.getByTestId('fix-file-PHOTO').setInputFiles(pdf('photo-nette.pdf'));
  await page.getByTestId('confirm-upload').click();
  await expect(photo).toContainText('Nouveau fichier reçu');
  await page.getByTestId('resubmit').click();
  await expect(page.getByTestId('dossier-current')).toContainText('Soumis');
  await logout();

  // Agent : la demande apparaît « Révisé » dans la file et sur sa fiche
  await signInAsAgent(page, request, 'INSCRIPTION_AGENT');
  const row = await queueRow(page, matricule);
  await expect(row.getByTestId('revised-tag')).toBeVisible();
  await row.getByTestId('open-enrollment').click();
  await expect(page.getByTestId('revised-notice')).toContainText('Dossier révisé');
});
