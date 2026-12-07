import { defineConfig, devices } from '@playwright/test';

/**
 * Tests de bout en bout (lot M4, étape 6).
 * Le front tourne sur un port dédié (4400) avec le serveur simulé (Prism, 4010) :
 * les tests ne gênent pas un `npm start` déjà ouvert sur 4200.
 * Les pannes sont simulées avec `page.route()` dans les tests eux-mêmes.
 */
// Typage minimal de process.env, pour ne pas ajouter @types/node au projet.
declare const process: { env: Record<string, string | undefined> };

const PORT = 4400;
const CI = !!process.env['CI'];

export default defineConfig({
  testDir: './tests-e2e',
  // tests-e2e/real : contre la vraie pile (playwright.real.config.ts), pas contre le serveur simulé.
  testIgnore: '**/real/**',
  outputDir: './tests-e2e/results',
  fullyParallel: true,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  workers: CI ? 2 : undefined,
  reporter: [
    ['list'],
    ['html', { outputFolder: './tests-e2e/report', open: 'never' }],
    ['json', { outputFile: './tests-e2e/report-data/results.json' }],
  ],
  expect: { timeout: 10_000 },
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Africa/Douala',
    // Preuves pour le rapport de tests : capture et trace de chaque test.
    screenshot: 'on',
    trace: 'on',
  },
  projects: [
    {
      name: 'ordinateur',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } },
    },
    {
      // F02 : téléphone d'entrée de gamme, 360 × 640.
      name: 'mobile',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 360, height: 640 },
        deviceScaleFactor: 2,
        isMobile: true,
        hasTouch: true,
      },
    },
  ],
  webServer: [
    {
      command: 'npm run mock',
      cwd: '../../docs/api',
      url: 'http://127.0.0.1:4010/api/formations',
      reuseExistingServer: true,
      timeout: 60_000,
    },
    {
      command: `npx ng serve --proxy-config proxy.mock.json --port ${PORT}`,
      url: `http://localhost:${PORT}`,
      reuseExistingServer: !CI,
      timeout: 180_000,
    },
  ],
});
