import { defineConfig } from '@playwright/test';

import base from './playwright.config';

/**
 * Captures d'écran des maquettes (docs/04-maquettes.md), en 1280 px et 360 px.
 * `npm run captures` : écrit les images dans docs/captures/{1280,360}/.
 */
export default defineConfig({
  ...base,
  testMatch: 'captures.capture.ts',
  reporter: [['list']],
  use: { ...base.use, screenshot: 'off', trace: 'off' },
});
