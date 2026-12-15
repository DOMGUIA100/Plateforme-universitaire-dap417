import { breakApi, expect, test, unavailable } from './support/fixtures';

// Typage minimal de Buffer (Node, où tournent les tests), pour ne pas ajouter @types/node au projet.
declare const Buffer: { from(text: string): Uint8Array };

/**
 * Écrans du lot M2 (Étudiants, Inscriptions) contre le serveur simulé du contrat (Prism).
 * Les cas que Prism ne sait pas produire (absence de profil, refus du service) sont simulés avec page.route().
 */
const problem = (status: number, title: string, detail: string) => ({
  status,
  contentType: 'application/problem+json',
  body: JSON.stringify({
    type: 'about:blank',
    title,
    status,
    detail,
    path: '/api',
    correlationId: 'e2e-m2',
    errors: [],
  }),
});

const emptyPage = JSON.stringify({
  content: [],
  page: { size: 20, number: 0, totalElements: 0, totalPages: 0 },
});

test.describe('Espace étudiant : profil, pièces, inscription, dossier', () => {
  test.beforeEach(async ({ signIn }) => {
    await signIn('STUDENT');
  });

  test('BF2 : le profil existant est affiché avec son matricule', async ({ page }) => {
    await page.goto('/etudiant/profil');
    await expect(page.getByTestId('matricule')).toHaveText('ETU-2026-AB12C345');
    await expect(page.getByTestId('profile-card')).toContainText('Bonamoussadi, Douala');
  });

  test('profil : l’étudiant modifie son téléphone et son adresse', async ({ page }) => {
    await page.goto('/etudiant/profil');
    await page.getByTestId('contact-edit').click();
    await page.getByTestId('contact-phone').fill('+237 677 11 22 33');
    await page.getByTestId('contact-address').fill('Bonamoussadi, Douala');
    const patch = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().endsWith('/api/students/me'),
    );
    await page.getByTestId('contact-save').click();
    expect((await patch).postDataJSON()).toEqual({
      phone: '+237 677 11 22 33',
      address: 'Bonamoussadi, Douala',
    });
    await expect(page.getByText('Coordonnées mises à jour.')).toBeVisible();
  });

  test('BF2 : sans profil, le formulaire le crée et affiche le matricule attribué', async ({
    page,
  }) => {
    let created = false;
    await page.route('**/api/students/me', (route) =>
      created
        ? route.fallback()
        : route.fulfill(problem(404, 'NOT_FOUND', 'Profil étudiant introuvable.')),
    );
    await page.goto('/etudiant/profil');
    await expect(page.getByTestId('profile-form-card')).toBeVisible();
    await expect(page.getByLabel('Prénom')).toHaveValue('Amina');

    await page.getByLabel('Téléphone').fill('abc');
    await page.getByTestId('profile-submit').click();
    await expect(page.locator('mat-error').getByText('Numéro invalide')).toBeVisible();
    await expect(page.getByTestId('form-error-summary')).toContainText('Téléphone');

    await page.getByLabel('Téléphone').fill('+237 6 90 00 00 00');
    const post = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/students/profile'),
    );
    created = true;
    await page.getByTestId('profile-submit').click();
    expect((await post).postDataJSON()).toMatchObject({
      firstName: 'Amina',
      lastName: 'MANGA',
      phone: '+237 6 90 00 00 00',
    });
    await expect(page.getByTestId('matricule')).toHaveText('ETU-2026-AB12C345');
  });

  test('amélioration 29 : avancement de l’envoi et annulation', async ({ page }) => {
    // Réponse retardée : l'envoi reste en cours le temps de l'annuler.
    await page.route('**/api/students/me/documents', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      await new Promise((resolve) => setTimeout(resolve, 5000));
      await route.fulfill({ status: 201, json: {} }).catch(() => undefined);
    });
    await page.goto('/etudiant/pieces');
    await page.getByTestId('file-BACCALAUREAT').setInputFiles({
      name: 'bac.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 ' + 'x'.repeat(200_000)),
    });
    await page.getByTestId('confirm-upload').click();
    const progress = page.locator('[data-doctype="BACCALAUREAT"]').getByTestId('upload-progress');
    await expect(progress).toContainText(/Envoi : \d+ %/);
    await progress.getByTestId('cancel-upload-progress').click();
    await expect(page.getByText('Envoi annulé.')).toBeVisible();
    await expect(progress).toBeHidden();
  });

  test('amélioration 30 : une photo trop lourde est réduite avant l’envoi', async ({
    page,
  }, testInfo) => {
    await page.goto('/etudiant/pieces');
    // La page doit être chargée : sinon « toBeHidden » réussit trop tôt et le champ n'existe pas encore.
    await expect(page.getByTestId('file-PHOTO')).toBeAttached();
    // « Photographier » n'apparaît que sur écran tactile.
    const camera = page.locator('[data-doctype="PHOTO"]').getByTestId('camera-button');
    if (testInfo.project.name === 'mobile') {
      await expect(camera).toBeVisible();
    } else {
      await expect(camera).toBeHidden();
    }
    // Image PNG bruitée de 2 400 × 2 400 px (plusieurs Mo), créée dans le navigateur puis choisie.
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = 2400;
      const context = canvas.getContext('2d')!;
      const pixels = context.createImageData(2400, 2400);
      for (let i = 0; i < pixels.data.length; i++)
        pixels.data[i] = i % 4 === 3 ? 255 : Math.floor(Math.random() * 256);
      context.putImageData(pixels, 0, 0);
      const blob = await new Promise<Blob>((resolve) =>
        canvas.toBlob((b) => resolve(b!), 'image/png'),
      );
      const input = document.querySelector<HTMLInputElement>('[data-testid="file-PHOTO"]')!;
      const transfer = new DataTransfer();
      transfer.items.add(new File([blob], 'photo-telephone.png', { type: 'image/png' }));
      input.files = transfer.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    const confirm = page.getByRole('dialog', { name: 'Vérifiez votre fichier' });
    await expect(confirm).toContainText('photo-telephone.jpg');
    await expect(confirm.getByTestId('confirm-upload')).toBeEnabled();
    await confirm.getByTestId('cancel-upload').click();
  });

  test('BF3 : les 4 pièces, leur état, et le dépôt d’un fichier', async ({ page }) => {
    await page.goto('/etudiant/pieces');
    await expect(page.getByTestId('document-card')).toHaveCount(4);
    await expect(page.locator('[data-doctype="CNI"]')).toContainText('Photo illisible');
    await expect(page.locator('[data-doctype="BACCALAUREAT"]')).toContainText('À déposer');

    // Refus avant l'envoi : format non accepté.
    await page
      .getByTestId('file-BACCALAUREAT')
      .setInputFiles({ name: 'bac.gif', mimeType: 'image/gif', buffer: Buffer.from('GIF89a') });
    await expect(
      page.locator('[data-doctype="BACCALAUREAT"] [data-testid="document-error"]'),
    ).toContainText('PDF, JPEG et PNG');

    const upload = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/students/me/documents'),
    );
    await page.getByTestId('file-BACCALAUREAT').setInputFiles({
      name: 'bac.pdf',
      mimeType: 'application/pdf',
      buffer: Buffer.from('%PDF-1.4 test'),
    });
    // Vérification avant l'envoi : l'étudiant confirme son fichier.
    const confirm = page.getByRole('dialog', { name: 'Vérifiez votre fichier' });
    await expect(confirm).toContainText('bac.pdf');
    await confirm.getByTestId('confirm-upload').click();
    const request = await upload;
    expect(request.headers()['content-type']).toContain('multipart/form-data');
    await expect(page.getByText('Pièce déposée : Diplôme du baccalauréat')).toBeVisible();
  });

  test('vérification avant l’envoi : aperçu de l’image, et « Choisir un autre fichier » n’envoie rien', async ({
    page,
  }) => {
    await page.goto('/etudiant/pieces');
    let posted = false;
    page.on('request', (r) => {
      if (r.method() === 'POST' && r.url().endsWith('/api/students/me/documents')) posted = true;
    });
    await page.getByTestId('file-PHOTO').setInputFiles({
      name: 'photo.png',
      mimeType: 'image/png',
      buffer: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    });
    const confirm = page.getByRole('dialog', { name: 'Vérifiez votre fichier' });
    await expect(confirm.getByTestId('upload-preview')).toBeVisible();
    await confirm.getByTestId('cancel-upload').click();
    await expect(confirm).toBeHidden();
    expect(posted).toBe(false);
  });

  test('BF3 : sans profil, le dépôt renvoie vers sa création', async ({ page }) => {
    await page.route('**/api/students/*/documents', (route) =>
      route.fulfill(problem(404, 'NOT_FOUND', 'Profil étudiant introuvable.')),
    );
    await page.goto('/etudiant/pieces');
    await expect(page.getByTestId('documents-no-profile')).toBeVisible();
    await page.getByRole('link', { name: 'Créer mon profil' }).click();
    await expect(page).toHaveURL(/\/etudiant\/profil$/);
  });

  test('RG6 : une demande en cours remplace le formulaire par son suivi', async ({ page }) => {
    await page.goto('/etudiant/inscription');
    await expect(page.getByTestId('enrollment-active')).toContainText('2026-2027');
    await expect(page.getByTestId('formation-option')).toHaveCount(0);
  });

  test('BF5 : choisir une formation et envoyer la demande ouvre le suivi du dossier', async ({
    page,
  }) => {
    await page.route('**/api/enrollments/my**', (route) =>
      route.request().url().includes('size=1')
        ? route.fulfill({ contentType: 'application/json', body: emptyPage })
        : route.fallback(),
    );
    await page.goto('/etudiant/inscription');
    await page.getByTestId('enrollment-submit').click();
    await expect(page.getByTestId('choose-formation')).toBeVisible();

    await page.getByRole('radio', { name: /Licence 3 Mathématiques/ }).check();
    await page.getByRole('radio', { name: 'Réinscription' }).check();
    const recap = page.getByTestId('enrollment-recap');
    await expect(recap).toContainText('Licence 3 Mathématiques');
    await expect(recap).toContainText('Réinscription');
    await expect(
      recap.getByTestId('recap-missing').or(recap.getByTestId('recap-ready')),
    ).toBeVisible();
    const post = page.waitForRequest(
      (r) => r.method() === 'POST' && r.url().endsWith('/api/enrollments'),
    );
    await page.getByTestId('enrollment-submit').click();
    expect((await post).postDataJSON()).toEqual({
      formationId: '22222222-2222-4222-8222-222222222222',
      academicYear: '2026-2027',
      type: 'REINSCRIPTION',
    });
    await expect(page).toHaveURL(/\/etudiant\/dossier$/);
  });

  test('amélioration 22 : date limite sur la page d’inscription et compte à rebours au tableau de bord', async ({
    page,
  }) => {
    await page.route('**/api/enrollments/my?*', (route) =>
      route.fulfill({ contentType: 'application/json', body: emptyPage }),
    );
    await page.goto('/etudiant');
    await expect(page.getByTestId('deadline-card')).toContainText('Clôture des inscriptions');
    await expect(page.getByTestId('deadline-card')).toContainText('28 février 2027');
    await page.getByTestId('deadline-card').getByRole('link', { name: 'Faire ma demande' }).click();
    await expect(page).toHaveURL(/\/etudiant\/inscription$/);
    await expect(page.getByTestId('formation-closing').first()).toContainText(
      "Inscriptions jusqu'au 28 février 2027",
    );
  });

  test('BF5 : le refus du service est affiché sans quitter le formulaire', async ({ page }) => {
    await page.route('**/api/enrollments/my**', (route) =>
      route.fulfill({ contentType: 'application/json', body: emptyPage }),
    );
    await page.route(
      (url) => url.pathname === '/api/enrollments',
      (route) =>
        route.request().method() === 'POST'
          ? route.fulfill(
              problem(
                409,
                'ACTIVE_ENROLLMENT_EXISTS',
                'Une demande active existe déjà pour cette année.',
              ),
            )
          : route.fallback(),
    );
    await page.goto('/etudiant/inscription');
    await page.getByRole('radio', { name: /Master 1 Informatique/ }).check();
    await page.getByTestId('enrollment-submit').click();
    await expect(page.getByTestId('enrollment-error')).toContainText(
      'Une demande active existe déjà',
    );
    await expect(page).toHaveURL(/\/etudiant\/inscription$/);
  });

  test('BF6 : le dossier montre l’étape actuelle et l’historique', async ({ page }) => {
    await page.goto('/etudiant/dossier');
    await expect(page.getByTestId('dossier-current')).toContainText('Master 1 Informatique');
    await expect(page.getByTestId('timeline-summary')).toBeVisible();
    await expect(page.getByTestId('history-entry')).toHaveCount(2);
    await expect(page.getByTestId('history-entry').first()).toContainText(
      "Prise en charge par l'agent",
    );
  });

  test('amélioration 20 : l’étudiant répond au message de l’agent depuis son dossier', async ({
    page,
  }) => {
    let replied = false;
    await page.route('**/api/enrollments/*/history', async (route) => {
      const response = await route.fetch();
      const entries = await response.json();
      const message = {
        ...entries[0],
        id: 'aaaaaaaa-0000-4000-8000-000000000001',
        kind: 'MESSAGE',
        comment: 'Passez au bureau B12 avec l’original.',
        createdAt: '2026-12-05T10:30:00Z',
      };
      const reply = {
        ...message,
        id: 'aaaaaaaa-0000-4000-8000-000000000002',
        kind: 'REPLY',
        comment: 'Je passe demain.',
        createdAt: '2026-12-05T11:00:00Z',
      };
      await route.fulfill({
        response,
        json: replied ? [...entries, message, reply] : [...entries, message],
      });
    });
    await page.route('**/replies', async (route) => {
      expect(route.request().postDataJSON()).toEqual({ message: 'Je passe demain.' });
      replied = true;
      await route.continue();
    });
    await page.goto('/etudiant/dossier');
    await expect(page.getByTestId('history-message')).toBeVisible();
    await page.getByTestId('reply-text').fill('Je passe demain.');
    await page.getByTestId('reply-send').click();
    await expect(page.getByText('Réponse envoyée au service des inscriptions.')).toBeVisible();
    await expect(page.getByTestId('history-reply')).toContainText('Votre réponse');
    await expect(page.getByTestId('reply-text')).toHaveValue('');
  });

  test('dossier INCOMPLET : motif du refus, remplacement depuis le dossier, puis nouvelle soumission', async ({
    page,
  }) => {
    await page.route('**/api/enrollments/my**', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.content[0].status = 'INCOMPLET';
      await route.fulfill({ response, json: body });
    });
    // Pièces : celles du serveur simulé (CNI refusée « Photo illisible », baccalauréat absent) jusqu'aux deux remplacements.
    let uploads = 0;
    await page.route('**/api/students/me/documents', async (route) => {
      uploads++;
      await route.continue();
    });
    await page.route('**/api/students/*/documents', async (route) => {
      if (route.request().method() !== 'GET' || uploads < 2) {
        return route.fallback();
      }
      // Réponse construite ici, sans passer par le serveur : une requête annulée par une nouvelle
      // lecture (« Response has been disposed ») ne fait plus échouer le test.
      const pending = ['CNI', 'BACCALAUREAT', 'RELEVE_NOTES', 'PHOTO'].map((docType, index) => ({
        originalFilename: 'piece.pdf',
        mimeType: 'application/pdf',
        sizeBytes: 120_000,
        id: `00000000-0000-4000-8000-00000000000${index}`,
        docType,
        complianceStatus: 'EN_ATTENTE',
        rejectionReason: null,
        uploadedAt: '2026-12-10T10:00:00Z',
      }));
      await route.fulfill({ json: pending });
    });

    await page.goto('/etudiant/dossier');
    await expect(page.getByTestId('dossier-incomplete')).toBeVisible();
    await expect(
      page.locator('[data-testid="fix-item"][data-doctype="CNI"] [data-testid="fix-reason"]'),
    ).toContainText('Photo illisible');
    await expect(page.getByTestId('upload-tips')).toBeVisible();
    await expect(page.getByTestId('resubmit')).toBeDisabled();

    for (const type of ['CNI', 'BACCALAUREAT']) {
      const sent = page.waitForResponse(
        (r) => r.request().method() === 'POST' && r.url().endsWith('/api/students/me/documents'),
      );
      await page.getByTestId(`fix-file-${type}`).setInputFiles({
        name: `${type.toLowerCase()}.pdf`,
        mimeType: 'application/pdf',
        buffer: Buffer.from('%PDF-1.4 nouvelle version'),
      });
      await page.getByTestId('confirm-upload').click();
      expect((await sent).ok()).toBe(true);
    }
    // État durable plutôt que le message éphémère (qui peut avoir disparu sur une machine chargée).
    await expect(
      page.locator('[data-testid="fix-item"][data-doctype="BACCALAUREAT"]'),
    ).toContainText('Nouveau fichier reçu');
    // La barre de parcours suit le dépôt sans attendre un changement de page.
    await expect(page.getByTestId('student-journey')).not.toContainText('refusée');
    await expect(page.getByTestId('fix-reason')).toHaveCount(0);
    await expect(page.getByTestId('resubmit')).toBeEnabled();
    const post = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/resubmit'));
    await page.getByTestId('resubmit').click();
    await post;
    await expect(page.getByText('Dossier soumis à nouveau')).toBeVisible();
  });

  test('N6 : Inscriptions arrêté, le dossier affiche l’erreur et « Réessayer »', async ({
    page,
  }) => {
    const restore = await breakApi(page, '/api/enrollments', (route) =>
      route.fulfill(unavailable('des inscriptions')),
    );
    await page.goto('/etudiant/dossier');
    await expect(page.getByTestId('state-error')).toContainText(
      'Le service des inscriptions est momentanément indisponible',
    );
    await restore();
    await page.getByTestId('retry').click();
    await expect(page.getByTestId('dossier-current')).toContainText('Master 1 Informatique');
  });
});

test.describe("Agent des inscriptions : file et examen d'une demande", () => {
  test.beforeEach(async ({ signIn }) => {
    await signIn('INSCRIPTION_AGENT');
  });

  test('file : compteurs à traiter, recherche et ordre de traitement', async ({ page }) => {
    await expect(page.getByTestId('queue-counter').first()).toContainText('à prendre en charge');
    const search = page.waitForRequest(
      (r) => r.url().includes('/api/enrollments?') && r.url().includes('q=AB12'),
    );
    await page.getByTestId('queue-search').fill('AB12');
    await search;
    const counter = page.getByTestId('queue-counter').first();
    const filtered = page.waitForRequest((r) => r.url().includes('status=SOUMIS'));
    await counter.click();
    await filtered;
    await expect(counter).toHaveAttribute('aria-pressed', 'true');
    await expect(page.getByTestId('table-row').first()).toBeVisible();
  });

  test('BF7 : la file des demandes, le filtre par statut et l’ouverture d’un dossier', async ({
    page,
  }) => {
    await expect(page).toHaveURL(/\/agent\/inscriptions$/);
    await expect(page.getByTestId('table-row')).toContainText(['ETU-2026-AB12C345']);

    const filtered = page.waitForRequest(
      (r) => r.url().includes('/api/enrollments?') && r.url().includes('status=INCOMPLET'),
    );
    await page.getByTestId('status-filter').click();
    await page.getByRole('option', { name: 'Incomplet' }).click();
    await filtered;

    await page.getByTestId('open-enrollment').first().click();
    await expect(page).toHaveURL(/\/agent\/inscriptions\/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f$/);
    await expect(page.getByRole('heading', { level: 1 })).toContainText('ETU-2026-AB12C345');
    await expect(page.getByTestId('student-card')).toContainText('Amina MANGA');
    await expect(page.getByTestId('review-document')).toHaveCount(4);
  });

  test('prise en charge (PATCH take) et vérification d’une pièce (PATCH review)', async ({
    page,
  }) => {
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    const take = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith('/take'));
    await page.getByTestId('take').click();
    await take;

    const review = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().endsWith('/review'),
    );
    await page.locator('[data-doctype="PHOTO"]').getByTestId('accept-document').click();
    expect((await review).postDataJSON()).toEqual({ status: 'CONFORME' });
  });

  test('pièce non conforme : le motif est obligatoire et envoyé', async ({ page }) => {
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await page.locator('[data-doctype="PHOTO"]').getByTestId('refuse-document').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByTestId('reason-confirm').click();
    await expect(dialog).toContainText('Le motif est obligatoire.');
    await dialog.getByTestId('reason-input').fill('Photo floue');
    const review = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().endsWith('/review'),
    );
    await dialog.getByTestId('reason-confirm').click();
    expect((await review).postDataJSON()).toEqual({
      status: 'NON_CONFORME',
      reason: 'Photo floue',
    });
  });

  test('pièce non conforme : un motif type explique à l’étudiant quoi corriger', async ({
    page,
  }) => {
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await page.locator('[data-doctype="PHOTO"]').getByTestId('refuse-document').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByRole('button', { name: 'Photo non conforme' }).click();
    await expect(dialog.getByTestId('reason-input')).toHaveValue(/fond clair et uni/);
    await dialog.getByTestId('reason-input').press('End');
    await dialog.getByTestId('reason-input').pressSequentially(' Votre photo a un fond sombre.');
    const review = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().endsWith('/review'),
    );
    await dialog.getByTestId('reason-confirm').click();
    const body = (await review).postDataJSON();
    expect(body.status).toBe('NON_CONFORME');
    expect(body.reason).toMatch(
      /^Photo non conforme : fond clair et uni.*Votre photo a un fond sombre\.$/,
    );
  });

  test('décision rendue : la page propose le dossier suivant de la file', async ({ page }) => {
    await page.route('**/api/enrollments/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), status: 'VALIDE' } });
    });
    const queue = page.waitForRequest(
      (r) => r.url().includes('/api/enrollments?') && r.url().includes('status=SOUMIS'),
    );
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await queue;
    await expect(page.getByTestId('queue-next')).toBeVisible();
  });

  test('aperçu d’une pièce sans la télécharger, puis décision depuis l’aperçu', async ({
    page,
  }) => {
    await page.route('**/api/students/documents/*/download', (route) =>
      route.fulfill({
        contentType: 'image/png',
        body: Buffer.from(
          'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
          'base64',
        ),
      }),
    );
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await page.locator('[data-doctype="PHOTO"]').getByTestId('preview-document').click();
    const dialog = page.getByRole('dialog');
    await expect(
      dialog.locator('[data-testid="preview-image"], [data-testid="preview-pdf"]'),
    ).toBeVisible();
    const review = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().endsWith('/review'),
    );
    await dialog.getByTestId('preview-accept').click();
    expect((await review).postDataJSON()).toEqual({ status: 'CONFORME' });
  });

  test('amélioration 19 : l’agent écrit à l’étudiant sans changer le statut', async ({ page }) => {
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await expect(page.getByTestId('message-send')).toBeDisabled();
    await page.getByLabel("Message à l'étudiant").fill('Passez au bureau B12 avec votre diplôme.');
    const sent = page.waitForRequest((r) => r.method() === 'POST' && r.url().endsWith('/messages'));
    await page.getByTestId('message-send').click();
    expect((await sent).postDataJSON()).toEqual({
      message: 'Passez au bureau B12 avec votre diplôme.',
    });
    await expect(page.getByText("Message envoyé à l'étudiant.")).toBeVisible();
    await expect(page.getByTestId('message-text')).toHaveValue('');
  });

  test('amélioration 34 : raccourcis clavier de l’agent', async ({ page }, testInfo) => {
    test.skip(testInfo.project.name === 'mobile', 'raccourcis clavier : ordinateur seulement');
    await page.route('**/api/enrollments/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), status: 'SOUMIS' } });
    });
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await expect(page.getByTestId('take')).toBeVisible();
    await page.keyboard.press('?');
    await expect(page.getByTestId('shortcuts-help')).toContainText('Prendre en charge');
    const take = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith('/take'));
    await page.keyboard.press('p');
    await take;
    // Pendant une saisie, les lettres restent dans le champ.
    await page.keyboard.press('m');
    await page.keyboard.type('pvrs');
    await expect(page.getByTestId('message-text')).toHaveValue('pvrs');
  });

  test('amélioration 32 : quitter la fiche avec un message non envoyé demande confirmation', async ({
    page,
  }) => {
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await page.getByLabel("Message à l'étudiant").fill('Brouillon en cours');
    const messages: string[] = [];
    page.once('dialog', (dialog) => {
      messages.push(dialog.message());
      void dialog.dismiss();
    });
    // Navigation interne vers la liste : lien « Toutes les demandes » de la fiche.
    await page.getByRole('link', { name: 'Toutes les demandes' }).click();
    await expect(page).toHaveURL(/\/agent\/inscriptions\/7d1c6f9e/);
    expect(messages[0]).toContain('modifications ne sont pas enregistrées');
    page.once('dialog', (dialog) => void dialog.accept());
    await page.getByRole('link', { name: 'Toutes les demandes' }).click();
    await expect(page).toHaveURL(/\/agent\/inscriptions$/);
  });

  test('amélioration 20 : la file et la fiche signalent la réponse de l’étudiant', async ({
    page,
  }) => {
    const replied = { studentRepliedAt: '2026-12-15T11:00:00Z' };
    await page.route('**/api/enrollments?*', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.content = body.content.map((item: object, index: number) =>
        index === 0 ? { ...item, ...replied } : item,
      );
      await route.fulfill({ response, json: body });
    });
    await page.route('**/api/enrollments/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), ...replied } });
    });
    await page.goto('/agent/inscriptions');
    await expect(page.getByTestId('reply-tag').first()).toContainText("Réponse de l'étudiant");
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await expect(page.getByTestId('reply-notice')).toContainText(
      "L'étudiant a répondu le 15 décembre",
    );
  });

  test('amélioration 24 : la file et la fiche disent quel agent traite la demande', async ({
    page,
  }) => {
    const reviewer = {
      status: 'EN_COURS_VERIFICATION',
      reviewerId: '11111111-2222-4333-8444-555555555555',
      reviewerName: 'Paul NDONGO',
      takenAt: '2026-12-15T10:12:00Z',
    };
    await page.route('**/api/enrollments?*', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.content = body.content.map((item: object, index: number) =>
        index === 0 ? { ...item, ...reviewer } : item,
      );
      await route.fulfill({ response, json: body });
    });
    await page.route('**/api/enrollments/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f', async (route) => {
      const response = await route.fetch();
      await route.fulfill({ response, json: { ...(await response.json()), ...reviewer } });
    });
    await page.goto('/agent/inscriptions');
    await expect(page.getByTestId('reviewer-tag').first()).toContainText('Pris par Paul N.');
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await expect(page.getByTestId('reviewer-notice')).toContainText(
      'En cours chez Paul N. depuis 15 décembre à',
    );
  });

  test('point 17 : « À traiter » rassemble ce qui attend l’agent et mène à la file filtrée', async ({
    page,
  }) => {
    await page.goto('/agent/a-traiter');
    const submitted = page.locator('[data-section="submitted"]');
    await expect(submitted.getByTestId('inbox-count')).toHaveText(/\d+/);
    await submitted.getByTestId('inbox-all').click();
    await expect(page).toHaveURL(/\/agent\/inscriptions\?statut=SOUMIS$/);
    const queue = page.waitForRequest(
      (r) => r.url().includes('/api/enrollments?') && r.url().includes('status=SOUMIS'),
    );
    await page.reload();
    await queue;
  });

  test('RG1 : une validation refusée (paiement non confirmé) est expliquée à l’agent', async ({
    page,
  }) => {
    await page.route('**/api/enrollments/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f', async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), status: 'EN_COURS_VERIFICATION' },
      });
    });
    await page.route('**/decide', (route) =>
      route.fulfill(
        problem(
          409,
          'PAYMENT_NOT_CONFIRMED',
          "La validation est impossible tant que le paiement associé n'est pas CONFIRME.",
        ),
      ),
    );
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    // Point 11 : la validation est d'abord confirmée ; « Annuler » a le focus et n'envoie rien.
    await page.getByTestId('validate').click();
    await expect(page.getByTestId('confirm-notified')).toContainText('notification et un e-mail');
    await expect(page.getByTestId('confirm-definitive')).toBeVisible();
    await expect(page.getByTestId('confirm-cancel')).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.getByTestId('confirm-message')).toBeHidden();
    await expect(page.getByTestId('decision-error')).toBeHidden();
    await page.getByTestId('validate').click();
    await page.getByTestId('confirm-ok').click();
    await expect(page.getByTestId('decision-error')).toContainText('paiement associé');
  });
});
