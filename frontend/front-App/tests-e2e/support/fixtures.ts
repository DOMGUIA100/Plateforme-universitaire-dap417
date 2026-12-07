import { Page, Route, test as base } from '@playwright/test';

import {
  AccountsPage,
  DashboardPage,
  HealthPage,
  LoginPage,
  NotificationsPage,
  RegisterPage,
  Role,
  Shell,
} from './pages';

interface Pages {
  login: LoginPage;
  register: RegisterPage;
  shell: Shell;
  dashboard: DashboardPage;
  notifications: NotificationsPage;
  accounts: AccountsPage;
  health: HealthPage;
  /** Ouvre une session de démonstration (vrai JWT de développement) pour le rôle donné. */
  signIn: (role: Role) => Promise<void>;
}

export const test = base.extend<Pages>({
  login: async ({ page }, use) => use(new LoginPage(page)),
  register: async ({ page }, use) => use(new RegisterPage(page)),
  shell: async ({ page }, use) => use(new Shell(page)),
  dashboard: async ({ page }, use) => use(new DashboardPage(page)),
  notifications: async ({ page }, use) => use(new NotificationsPage(page)),
  accounts: async ({ page }, use) => use(new AccountsPage(page)),
  health: async ({ page }, use) => use(new HealthPage(page)),
  signIn: async ({ login }, use) =>
    use(async (role) => {
      await login.open();
      await login.signInAs(role);
    }),
});

export { expect } from '@playwright/test';

/** Problem du contrat, tel que la Gateway le renvoie quand un service est arrêté (N6). */
export function unavailable(service: string) {
  return {
    status: 503,
    contentType: 'application/problem+json',
    body: JSON.stringify({
      type: 'about:blank',
      title: 'SERVICE_UNAVAILABLE',
      status: 503,
      detail: `Le service ${service} est momentanément indisponible. Votre dossier n'a pas été modifié.`,
      path: '/api',
      correlationId: 'e2e-0000-panne',
      errors: [],
    }),
  };
}

/** Simule une panne sur les appels dont l'URL contient `fragment`. Renvoie de quoi la lever. */
export async function breakApi(
  page: Page,
  fragment: string,
  respond: (route: Route) => Promise<void>,
): Promise<() => Promise<void>> {
  const matcher = (url: URL) => url.pathname.startsWith('/api/') && url.pathname.includes(fragment);
  await page.route(matcher, respond);
  return () => page.unroute(matcher);
}
