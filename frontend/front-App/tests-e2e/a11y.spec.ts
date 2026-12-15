import AxeBuilder from '@axe-core/playwright';
import { Page, TestInfo } from '@playwright/test';

import { breakApi, expect, test, unavailable } from './support/fixtures';
import { Role } from './support/pages';

/** Règles WCAG 2.1 niveaux A et AA (cahier §11.2). */
const WCAG = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'];

async function audit(page: Page, testInfo: TestInfo): Promise<void> {
  // Audit sur un écran stable : plus aucun chargement en cours.
  await expect(page.getByTestId('state-loading')).toHaveCount(0);
  await expect(page.getByRole('progressbar')).toHaveCount(0);
  // axe reconnaît une icône de police (« manage_accounts ») seulement une fois la police chargée ;
  // avant, il la prend pour du texte visible (faux positif label-content-name-mismatch).
  const iconFontReady = await page.evaluate(async () => {
    await document.fonts.load('24px "Material Symbols Outlined"', 'home');
    await document.fonts.ready;
    return document.fonts.check('24px "Material Symbols Outlined"', 'home');
  });
  expect(iconFontReady, "police d'icônes chargée avant l'audit").toBe(true);
  const results = await new AxeBuilder({ page }).withTags(WCAG).analyze();
  await testInfo.attach('axe-resultats.json', {
    body: JSON.stringify(results, null, 2),
    contentType: 'application/json',
  });
  const summary = results.violations.map(
    (v) =>
      `${v.id} (${v.impact}) : ${v.help} — ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`,
  );
  expect(summary, 'violations WCAG relevées par axe-core').toEqual([]);
}

const SCREENS: { name: string; role: Role | null; path: string; ready: string }[] = [
  { name: 'connexion', role: null, path: '/connexion', ready: 'Se connecter' },
  { name: 'création de compte', role: null, path: '/inscription', ready: 'Créer mon compte' },
  {
    name: 'mot de passe oublié',
    role: null,
    path: '/mot-de-passe-oublie',
    ready: 'Recevoir le lien',
  },
  {
    name: 'nouveau mot de passe',
    role: null,
    path: '/mot-de-passe/nouveau?token=abc',
    ready: 'Enregistrer mon nouveau mot de passe',
  },
  {
    name: 'changer mon mot de passe',
    role: 'STUDENT',
    path: '/compte/mot-de-passe',
    ready: 'Mot de passe actuel',
  },
  { name: 'tableau de bord', role: 'STUDENT', path: '/etudiant', ready: 'Master 1 Informatique' },
  {
    name: 'notifications',
    role: 'STUDENT',
    path: '/etudiant/notifications',
    ready: 'Inscription validée',
  },
  {
    name: 'préférences e-mail',
    role: 'STUDENT',
    path: '/etudiant/notifications/preferences',
    ready: 'Toujours par e-mail',
  },
  { name: 'mon profil', role: 'STUDENT', path: '/etudiant/profil', ready: 'ETU-2026-AB12C345' },
  { name: 'mes pièces', role: 'STUDENT', path: '/etudiant/pieces', ready: 'Photo illisible' },
  { name: 'aide', role: 'STUDENT', path: '/etudiant/aide', ready: 'Questions fréquentes' },
  { name: 'attestation', role: 'STUDENT', path: '/etudiant/attestation', ready: 'Attestation' },
  {
    name: "demande d'inscription",
    role: 'STUDENT',
    path: '/etudiant/inscription',
    ready: 'Suivre mon dossier',
  },
  {
    name: 'mon dossier',
    role: 'STUDENT',
    path: '/etudiant/dossier',
    ready: "Prise en charge par l'agent",
  },
  {
    name: 'file des demandes',
    role: 'INSCRIPTION_AGENT',
    path: '/agent/inscriptions',
    ready: 'ETU-2026-AB12C345',
  },
  {
    name: "examen d'une demande",
    role: 'INSCRIPTION_AGENT',
    path: '/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f',
    ready: 'Amina MANGA',
  },
  {
    name: 'comptes et rôles',
    role: 'ADMIN',
    path: '/admin/comptes',
    ready: 'amina.manga@univ.test',
  },
  { name: 'santé des services', role: 'ADMIN', path: '/admin/sante', ready: 'Paiements' },
  {
    name: 'catalogue des composants',
    role: 'ADMIN',
    path: '/composants',
    ready: 'Pièces justificatives',
  },
  { name: 'accès refusé', role: 'STUDENT', path: '/acces-refuse', ready: 'Accès refusé' },
  // Écrans du lot M3 (Paiements, Résultats).
  {
    name: 'paiements (étudiant)',
    role: 'STUDENT',
    path: '/etudiant/paiements',
    ready: 'Frais payés',
  },
  { name: 'mes résultats', role: 'STUDENT', path: '/etudiant/resultats', ready: 'Moyenne' },
  {
    name: 'paiements (agent financier)',
    role: 'FINANCE_AGENT',
    path: '/agent/paiements',
    ready: 'PAY-2026-',
  },
  {
    name: 'alertes financières',
    role: 'FINANCE_AGENT',
    path: '/agent/alertes',
    ready: 'Dossier rejeté après paiement',
  },
  {
    name: 'saisie des notes',
    role: 'ACADEMIC_AGENT',
    path: '/agent/notes',
    ready: 'Importer un fichier CSV',
  },
  {
    name: 'publication des notes',
    role: 'ACADEMIC_AGENT',
    path: '/agent/publication',
    ready: 'Que publier ?',
  },
  // Écrans ajoutés pour la communication avec l'utilisateur (points 10 à 18).
  {
    name: 'à traiter (agent des inscriptions)',
    role: 'INSCRIPTION_AGENT',
    path: '/agent/a-traiter',
    ready: 'Nouvelles demandes',
  },
  {
    name: 'à traiter (agent financier)',
    role: 'FINANCE_AGENT',
    path: '/agent/a-traiter',
    ready: 'Paiements à confirmer',
  },
];

test.describe('Accessibilité (axe-core, WCAG 2.1 AA)', () => {
  for (const screen of SCREENS) {
    test(`écran ${screen.name}`, async ({ page, signIn }, testInfo) => {
      if (screen.role) {
        await signIn(screen.role);
      }
      await page.goto(screen.path);
      await expect(page.locator('body')).toContainText(screen.ready);
      await audit(page, testInfo);
    });
  }

  test('état d’erreur (service arrêté)', async ({ page, signIn, dashboard }, testInfo) => {
    await signIn('STUDENT');
    await breakApi(page, '/api/payments', (route) => route.fulfill(unavailable('des paiements')));
    await dashboard.open();
    await expect(dashboard.payments().error()).toBeVisible();
    await audit(page, testInfo);
  });

  test('dossier incomplet : pièces à corriger et motif du refus', async ({
    page,
    signIn,
  }, testInfo) => {
    await signIn('STUDENT');
    await page.route('**/api/enrollments/my**', async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      body.content[0].status = 'INCOMPLET';
      await route.fulfill({ response, json: body });
    });
    await page.goto('/etudiant/dossier');
    await expect(page.getByTestId('fix-reason').first()).toBeVisible();
    await audit(page, testInfo);
  });

  test('point 20 : bandeau et visite guidée (agent)', async ({ page, signIn }, testInfo) => {
    await signIn('FINANCE_AGENT');
    await expect(page.getByTestId('tour-banner')).toBeVisible();
    await audit(page, testInfo);
    await page.getByTestId('tour-start').click();
    await expect(page.getByTestId('tour-text')).toBeVisible();
    await audit(page, testInfo);
  });

  test('point 20 : confirmation de la validation d’une inscription', async ({
    page,
    signIn,
  }, testInfo) => {
    await signIn('INSCRIPTION_AGENT');
    await page.route('**/api/enrollments/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f', async (route) => {
      if (route.request().method() !== 'GET') return route.fallback();
      const response = await route.fetch();
      await route.fulfill({
        response,
        json: { ...(await response.json()), status: 'EN_COURS_VERIFICATION' },
      });
    });
    await page.goto('/agent/inscriptions/7d1c6f9e-2a4b-4c8d-9e0f-1a2b3c4d5e6f');
    await page.getByTestId('validate').click();
    await expect(page.getByTestId('confirm-notified')).toBeVisible();
    await audit(page, testInfo);
  });

  test('point 20 : service lent et infobulle d’un statut', async ({ page, signIn }, testInfo) => {
    test.setTimeout(60_000);
    await signIn('STUDENT');
    await page.goto('/etudiant/paiements');
    const badge = page.locator('app-status-badge[data-status="CONFIRME"]').first();
    await badge.focus();
    await page.keyboard.press('Shift+Tab');
    await page.keyboard.press('Tab');
    await expect(page.locator('.mat-mdc-tooltip')).toBeVisible();
    await audit(page, testInfo);
    await page.route('**/api/payments/my**', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 9_000));
      await route.fallback();
    });
    await page.getByTestId('user-menu').focus();
    await page.reload();
    await expect(page.getByTestId('slow-banner')).toBeVisible({ timeout: 12_000 });
    await audit(page, testInfo);
  });

  test('boîte de dialogue de changement de rôle', async ({ page, signIn, accounts }, testInfo) => {
    await signIn('ADMIN');
    await accounts.open();
    await accounts.editRoleButton('Amina MANGA').click();
    await expect(accounts.dialog()).toBeVisible();
    await audit(page, testInfo);
  });
});

// Amélioration 36 : mêmes exigences de contraste en thème sombre (système réglé en sombre).
test.describe('Accessibilité en thème sombre', () => {
  const DARK = [
    'connexion',
    'création de compte',
    'tableau de bord',
    'notifications',
    'mes pièces',
    'mon dossier',
    "examen d'une demande",
  ];
  for (const screen of SCREENS.filter((s) => DARK.includes(s.name))) {
    test(`écran ${screen.name} (sombre)`, async ({ page, signIn }, testInfo) => {
      await page.emulateMedia({ colorScheme: 'dark' });
      if (screen.role) {
        await signIn(screen.role);
      }
      await page.goto(screen.path);
      await expect(page.locator('body')).toContainText(screen.ready);
      await audit(page, testInfo);
    });
  }
});
