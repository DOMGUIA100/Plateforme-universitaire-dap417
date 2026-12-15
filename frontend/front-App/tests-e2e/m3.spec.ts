import { expect, test } from './support/fixtures';

// Typage minimal de Buffer (Node, où tournent les tests), pour ne pas ajouter @types/node au projet.
declare const Buffer: { from(text: string): Uint8Array };

/**
 * Écrans du lot M3 (Paiements, Résultats) côté agents, contre le serveur simulé du contrat (Prism).
 * Les réponses que Prism ne sait pas produire (paiement confirmé après le PATCH) sont simulées avec page.route().
 */
test.describe('Agent financier : paiements et alertes', () => {
  test.beforeEach(async ({ signIn }) => {
    await signIn('FINANCE_AGENT');
  });

  test('BF9 : confirme un paiement reçu à la caisse, avec un commentaire', async ({ page }) => {
    let confirmation: unknown = null;
    await page.route('**/api/payments/*/offline-confirmation', async (route) => {
      confirmation = route.request().postDataJSON();
      await route.fulfill({
        json: {
          id: 'c3d4e5f6-a7b8-4c9d-8e0f-1a2b3c4d5e6f',
          paymentRef: 'PAY-2026-00412',
          enrollmentId: '7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f',
          studentUserId: '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f',
          amount: 50000,
          channel: 'CASH',
          status: 'CONFIRME',
          confirmedBy: '6d5c4b3a-2918-4f7e-8d6c-5b4a39281706',
          createdAt: '2026-12-04T14:00:00Z',
          updatedAt: '2026-12-04T15:00:00Z',
        },
      });
    });
    await page.goto('/agent/paiements');
    await expect(page.getByRole('heading', { name: 'Paiements', level: 1 })).toBeVisible();
    await page.getByTestId('confirm-offline').first().click();
    const dialog = page.getByRole('dialog');
    await expect(dialog).toContainText('Confirmer le paiement PAY-2026-00412');
    await dialog.getByTestId('offline-comment').fill('Reçu de caisse n° 2026-0412');
    await dialog.getByTestId('offline-confirm').click();
    await expect(
      page.getByText("Paiement PAY-2026-00412 confirmé : l'étudiant est prévenu."),
    ).toBeVisible();
    expect(confirmation).toEqual({ comment: 'Reçu de caisse n° 2026-0412' });
  });

  test('scénario 4 : alerte « dossier rejeté après paiement » avec la marche à suivre', async ({
    page,
  }) => {
    await page.goto('/agent/alertes');
    const alert = page.getByTestId('financial-alert').first();
    await expect(alert).toContainText('Dossier rejeté après paiement');
    await expect(alert).toContainText('PAY-2026-00412');
    await expect(alert).toContainText('Remboursement à traiter');
  });
});

test.describe('Scolarité : saisie, import et publication des notes', () => {
  test.beforeEach(async ({ signIn }) => {
    await signIn('ACADEMIC_AGENT');
  });

  test('BF10 : import CSV avec rapport ligne par ligne', async ({ page }) => {
    await page.goto('/agent/notes');
    await expect(page.getByRole('heading', { name: 'Saisie des notes', level: 1 })).toBeVisible();
    await page.getByTestId('csv-input').setInputFiles({
      name: 'notes-S1.csv',
      mimeType: 'text/csv',
      buffer: Buffer.from(
        'studentUserId;academicYear;semester;ueCode;ueTitle;credits;grade\n' +
          '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f;2026-2027;S1;INF411;Architecture;6;14,5\n',
      ),
    });
    const report = page.getByTestId('import-report');
    await expect(report).toContainText('notes-S1.csv');
    await expect(report).toContainText('41 note(s) enregistrée(s) en brouillon');
    await expect(page.getByTestId('import-error-row')).toContainText('17');
  });

  test('BF10 : une note saisie à la main part en brouillon', async ({ page }) => {
    await page.goto('/agent/notes');
    // Amélioration : l'étudiant se cherche par son nom, plus besoin de recopier un identifiant.
    await page.getByTestId('student-picker').fill('manga');
    await page.getByTestId('student-option').filter({ hasText: 'Amina MANGA' }).click();
    await expect(page.getByTestId('student-picker-hint').first()).toContainText(
      'Étudiant choisi : Amina MANGA',
    );
    await page.getByLabel("Code de l'UE").fill('INF411');
    await page.getByLabel("Intitulé de l'UE").fill('Architecture orientée services');
    await page.getByTestId('grade-input').fill('14,5');
    await page.getByTestId('draft-save').click();
    await expect(page.getByText(/enregistrée en brouillon/)).toBeVisible();
  });

  test('RG4 : la publication demande une confirmation puis annonce le nombre de notes', async ({
    page,
  }) => {
    await page.goto('/agent/publication');
    await page.getByTestId('ue-codes').fill('INF411, DAP417');
    await page.getByTestId('publish-start').click();
    const confirm = page.getByTestId('publish-confirm');
    await expect(confirm).toContainText('INF411, DAP417');
    await expect(confirm).toContainText('ne pourront plus être modifiées');
    await page.getByTestId('publish-confirm-button').click();
    await expect(page.getByTestId('publish-report')).toContainText('84 note(s) publiée(s)');
  });

  test('menu : plus aucun écran « Bientôt »', async ({ page }) => {
    const toggle = page.getByTestId('menu-toggle');
    if (await toggle.isVisible()) {
      await toggle.click();
    }
    const nav = page.getByRole('navigation', { name: 'Navigation principale' });
    await expect(nav.getByRole('link', { name: /Publication des notes/ })).toBeVisible();
    await expect(nav.getByTestId('nav-soon')).toHaveCount(0);
  });
});
