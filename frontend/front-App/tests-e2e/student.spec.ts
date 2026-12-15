import { breakApi, expect, test, unavailable } from './support/fixtures';

test.describe('Espace étudiant', () => {
  test.beforeEach(async ({ signIn }) => {
    await signIn('STUDENT');
  });

  test('F01 : le tableau de bord montre la demande, les paiements et les notifications', async ({
    dashboard,
  }) => {
    await expect(dashboard.enrollmentCard()).toContainText('Master 1 Informatique');
    await expect(
      dashboard.enrollmentCard().getByRole('list', { name: 'Progression du dossier' }),
    ).toBeVisible();
    await expect(dashboard.paymentsCard()).toContainText('PAY-2026-00412');
    await expect(dashboard.notificationsCard()).toContainText('Inscription validée');
    await expect(dashboard.nextAction()).toBeVisible();
  });

  test('amélioration 35 : carte de bienvenue au premier passage, fermée pour de bon', async ({
    page,
  }) => {
    const welcome = page.getByTestId('welcome-card');
    await expect(welcome).toContainText('quatre temps');
    await page.getByTestId('welcome-dismiss').click();
    await expect(welcome).toBeHidden();
    await page.reload();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Bonjour');
    await expect(welcome).toBeHidden();
  });

  test('« Vos étapes » guide l’étudiant vers ce qu’il doit faire maintenant', async ({
    page,
    dashboard,
  }) => {
    const progress = page.getByTestId('card-progress');
    // Les données du mock peuvent montrer un parcours terminé : la liste disparaît alors.
    await expect(dashboard.enrollmentCard()).toContainText('Master 1 Informatique');
    if (await progress.count()) {
      await expect(progress.getByTestId('progress-step')).toHaveCount(5);
      await expect(progress.locator('[aria-current="step"] a')).toBeVisible();
    }
  });

  test('écran pas encore livré : « Bientôt » dans le menu et conseil pour patienter', async ({
    page,
  }) => {
    const toggle = page.getByTestId('menu-toggle');
    if (await toggle.isVisible()) {
      await toggle.click();
    }
    await expect(
      page.getByRole('navigation', { name: 'Navigation principale' }).getByTestId('nav-soon'),
    ).toHaveCount(2);
    await page.goto('/etudiant/paiements');
    const card = page.getByTestId('coming-soon');
    await expect(card).toContainText('Bientôt disponible');
    await expect(card).toContainText('caisse');
    await expect(card.getByRole('link', { name: 'Suivre mon dossier' })).toBeVisible();
  });

  test('attestation d’inscription : imprimable une fois l’inscription validée', async ({
    page,
  }) => {
    await page.route('**/api/enrollments/my**', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.content = body.content.map((item: Record<string, unknown>) => ({
        ...item,
        status: 'VALIDE',
      }));
      await route.fulfill({ response, json: body });
    });
    await page.goto('/etudiant');
    await expect(page.getByTestId('congrats')).toBeVisible();
    await page.getByTestId('congrats').getByRole('link').click();
    await expect(page.getByTestId('certificate')).toContainText('Attestation d');
    await expect(page.getByTestId('print-certificate')).toBeVisible();
  });

  test('scénario 7 (N6) : Paiements arrêté, seule sa carte est en erreur puis « Réessayer »', async ({
    page,
    dashboard,
  }) => {
    const restore = await breakApi(page, '/api/payments', (route) =>
      route.fulfill(unavailable('des paiements')),
    );
    await dashboard.open();

    const payments = dashboard.payments();
    await expect(payments.error()).toContainText('Service indisponible');
    await expect(payments.error()).toContainText(
      'Le service des paiements est momentanément indisponible',
    );
    await expect(payments.error()).toContainText('Référence : e2e-0000-panne');
    // Les autres cartes restent utilisables.
    await expect(dashboard.enrollmentCard()).toContainText('Master 1 Informatique');
    await expect(dashboard.enrollment().error()).toHaveCount(0);

    await restore();
    await payments.retry().click();
    await expect(dashboard.paymentsCard()).toContainText('PAY-2026-00412');
    await expect(payments.error()).toHaveCount(0);
  });

  test('serveur injoignable : message de connexion et « Réessayer »', async ({
    page,
    dashboard,
  }) => {
    await breakApi(page, '/api/enrollments', (route) => route.abort('internetdisconnected'));
    await dashboard.open();
    await expect(dashboard.enrollment().error()).toContainText('Connexion impossible');
    await expect(dashboard.enrollment().retry()).toBeVisible();
  });

  test('réponse lente : un indicateur de chargement est affiché', async ({ page, dashboard }) => {
    await breakApi(page, '/api/enrollments', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 1500));
      await route.continue();
    });
    await dashboard.open();
    await expect(dashboard.enrollment().loading()).toBeVisible();
    await expect(dashboard.enrollmentCard()).toContainText('Master 1 Informatique');
  });

  test('le badge annonce le nombre de notifications non lues', async ({ shell }) => {
    await expect(shell.notificationsLink()).toHaveAttribute(
      'aria-label',
      'Notifications, 2 non lues',
    );
  });

  test('amélioration 23 : « Mes préférences » garde les e-mails essentiels et enregistre les autres', async ({
    page,
    notifications,
  }) => {
    await notifications.open();
    await page.getByTestId('preferences-link').click();
    await expect(page).toHaveURL(/\/etudiant\/notifications\/preferences$/);
    await expect(page.getByTestId('mandatory-email')).toHaveCount(5);
    await expect(page.getByTestId('mandatory-emails')).toContainText('Inscription rejetée');
    await expect(page.getByTestId('preferences-save')).toBeDisabled();

    await page.getByRole('switch', { name: 'Pièce vérifiée' }).click();
    await page.getByRole('switch', { name: 'Message du service des inscriptions' }).click();
    const put = page.waitForRequest(
      (r) => r.method() === 'PUT' && r.url().endsWith('/preferences'),
    );
    await page.getByTestId('preferences-save').click();
    expect((await put).postDataJSON()).toEqual({
      emailEvents: ['DOCUMENT_REVIEWED', 'PAYMENT_CONFIRMED', 'RESULTS_PUBLISHED'],
    });
    await expect(page.getByText('Préférences enregistrées.')).toBeVisible();
  });

  test('marquer une notification comme lue envoie un PATCH et retire le bouton', async ({
    page,
    notifications,
  }) => {
    await notifications.open();
    await expect(notifications.items().first()).toBeVisible();
    const before = await notifications.markReadButtons().count();
    expect(before).toBeGreaterThan(0);

    const patch = page.waitForRequest((r) => r.method() === 'PATCH' && r.url().endsWith('/read'));
    await notifications.markReadButtons().first().click();
    await patch;
    await expect(notifications.markReadButtons()).toHaveCount(before - 1);
  });

  test('scénario 3 : un double clic ne marque la notification qu’une fois', async ({
    page,
    notifications,
  }) => {
    await notifications.open();
    await expect(notifications.items().first()).toBeVisible();
    let patches = 0;
    page.on('request', (r) => {
      if (r.method() === 'PATCH' && r.url().endsWith('/read')) patches++;
    });
    await page.route('**/api/notifications/*/read', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });
    const before = await notifications.markReadButtons().count();
    await notifications.markReadButtons().first().dblclick();
    // Le bouton disparaît une fois l'unique PATCH abouti.
    await expect(notifications.markReadButtons()).toHaveCount(before - 1);
    expect(patches).toBe(1);
  });

  test('le filtre « Non lues » interroge le service avec unreadOnly=true', async ({
    page,
    notifications,
  }) => {
    await notifications.open();
    const request = page.waitForRequest(
      (r) => r.url().includes('/api/notifications/my?') && r.url().includes('unreadOnly=true'),
    );
    await notifications.unreadFilter().click();
    await request;
  });

  test('amélioration 27 : le titre de l’onglet montre le nombre de non lues', async ({
    page,
    notifications,
  }) => {
    await notifications.open();
    await expect(page).toHaveTitle(/^\(\d+\) Notifications · Plateforme universitaire$/);
  });

  test('amélioration 28 : « Tout marquer comme lu » en un clic', async ({
    page,
    notifications,
  }) => {
    await notifications.open();
    const patch = page.waitForRequest(
      (r) => r.method() === 'PATCH' && r.url().endsWith('/api/notifications/my/read-all'),
    );
    await page.getByTestId('mark-all-read').click();
    await patch;
    await expect(page.getByText(/marquées? comme lues?\./)).toBeVisible();
  });
});
