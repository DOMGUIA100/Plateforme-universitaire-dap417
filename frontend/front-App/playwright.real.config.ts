import { defineConfig, devices } from '@playwright/test';

declare const process: { env: Record<string, string | undefined> };

/**
 * Tests contre la VRAIE pile (pas de serveur simulé) : interface → Gateway → services.
 * Prérequis, depuis la racine du dépôt :
 *   .\infra\integration\start.ps1                     (Gateway, Authentification, services de M2, PostgreSQL)
 *   cd frontend/front-App ; npm run start:gateway      (interface sur http://localhost:4200 ; GATEWAY_URL si autre port)
 * puis : npm run e2e:real
 * REAL_BASE_URL permet de viser une autre adresse (ex. http://localhost:4300).
 */
export default defineConfig({
  testDir: './tests-e2e/real',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  outputDir: './tests-e2e/results-real',
  use: {
    baseURL: process.env['REAL_BASE_URL'] ?? 'http://localhost:4200',
    locale: 'fr-FR',
    // Production locale : certificat auto-signé (infra/prod/init-secrets.ps1).
    ignoreHTTPSErrors: true,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [{ name: 'ordinateur', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } }],
});
