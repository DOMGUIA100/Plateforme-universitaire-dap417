import { Locator, Page } from '@playwright/test';

import { HOME, testSession } from './test-session';

/**
 * Page Objects : ils savent OÙ cliquer et QUOI lire, jamais ce qui est attendu.
 * Les assertions restent dans les fichiers de test.
 * Sélecteurs : rôles ARIA et `data-testid`, jamais de classes CSS.
 */

export type Role = 'STUDENT' | 'INSCRIPTION_AGENT' | 'FINANCE_AGENT' | 'ACADEMIC_AGENT' | 'ADMIN';

export class LoginPage {
  constructor(private readonly page: Page) {}

  readonly expiredNotice = () => this.page.getByTestId('session-expired');

  async open(query = ''): Promise<void> {
    await this.page.goto(`/connexion${query}`);
  }

  readonly email = () => this.page.getByLabel('Adresse e-mail');
  readonly password = () => this.page.getByLabel('Mot de passe', { exact: true });
  readonly submitButton = () => this.page.getByRole('button', { name: 'Se connecter' });
  readonly error = () => this.page.getByTestId('login-error');

  /**
   * Session de test du rôle (serveur simulé), posée dans l'onglet ; puis, comme après une vraie
   * connexion, retour à la page demandée (`?retour=`) ou à l'accueil du rôle. À appeler depuis une
   * page de l'application (la connexion, en général).
   */
  async signInAs(role: Role): Promise<void> {
    await this.page.evaluate(
      (session) => sessionStorage.setItem('dap417.session', JSON.stringify(session)),
      testSession(role),
    );
    const retour = new URL(this.page.url()).searchParams.get('retour');
    const target =
      retour && retour.startsWith('/') && !retour.startsWith('//') ? retour : HOME[role];
    await this.page.goto(target);
    await this.page.waitForURL((url) => !url.pathname.startsWith('/connexion'));
    // Comme après une vraie connexion : l'en-tête de l'application est affiché.
    await this.page.getByTestId('user-menu').waitFor();
  }

  /** Vrai formulaire de connexion (POST /api/auth/login). */
  async signInWith(email: string, password: string): Promise<void> {
    await this.email().fill(email);
    await this.password().fill(password);
    await this.submitButton().click();
  }
}

export class RegisterPage {
  constructor(private readonly page: Page) {}

  readonly submitButton = () => this.page.getByRole('button', { name: 'Créer mon compte' });
  readonly emailTaken = () => this.page.getByTestId('email-taken');

  async open(): Promise<void> {
    await this.page.goto('/inscription');
  }

  async fill(values: {
    firstName: string;
    lastName: string;
    email: string;
    password: string;
    confirm?: string;
  }) {
    await this.page.getByLabel('Prénom').fill(values.firstName);
    await this.page.getByLabel('Nom', { exact: true }).fill(values.lastName);
    await this.page.getByLabel('Adresse e-mail').fill(values.email);
    await this.page.getByLabel('Mot de passe', { exact: true }).fill(values.password);
    await this.page.getByLabel('Confirmer le mot de passe').fill(values.confirm ?? values.password);
  }
}

export class Shell {
  constructor(private readonly page: Page) {}

  readonly menuToggle = () => this.page.getByTestId('menu-toggle');
  readonly navigation = () => this.page.getByRole('navigation', { name: 'Navigation principale' });
  readonly notificationsLink = () => this.page.getByTestId('notifications-link');
  readonly heading = () => this.page.getByRole('heading', { level: 1 });

  async openMenuIfCollapsed(): Promise<void> {
    if (await this.menuToggle().isVisible()) {
      await this.menuToggle().click();
    }
  }

  async goTo(label: string): Promise<void> {
    await this.openMenuIfCollapsed();
    await this.navigation().getByRole('link', { name: label, exact: true }).click();
  }

  async logout(): Promise<void> {
    await this.page.getByTestId('user-menu').click();
    await this.page.getByTestId('logout').click();
  }
}

/** Les 4 états de `<app-async-state>` à l'intérieur d'une zone donnée. */
export class AsyncZone {
  constructor(private readonly root: Locator) {}

  readonly loading = () => this.root.getByTestId('state-loading');
  readonly error = () => this.root.getByTestId('state-error');
  readonly empty = () => this.root.getByTestId('state-empty');
  readonly retry = () => this.root.getByTestId('retry');
}

export class DashboardPage {
  constructor(private readonly page: Page) {}

  readonly enrollmentCard = () => this.page.getByTestId('card-enrollment');
  readonly paymentsCard = () => this.page.getByTestId('card-payments');
  readonly notificationsCard = () => this.page.getByTestId('card-notifications');
  readonly nextAction = () => this.page.getByTestId('next-action');
  readonly payments = () => new AsyncZone(this.paymentsCard());
  readonly enrollment = () => new AsyncZone(this.enrollmentCard());

  async open(): Promise<void> {
    await this.page.goto('/etudiant');
  }
}

export class NotificationsPage {
  constructor(private readonly page: Page) {}

  readonly items = () => this.page.getByTestId('notification');
  readonly markReadButtons = () => this.page.getByTestId('mark-read');
  readonly unreadFilter = () => this.page.getByTestId('filter-unread');

  async open(): Promise<void> {
    await this.page.goto('/etudiant/notifications');
  }
}

export class AccountsPage {
  constructor(private readonly page: Page) {}

  readonly rows = () => this.page.getByRole('row');
  readonly search = () => this.page.getByTestId('search');
  readonly editRoleButton = (name: string) =>
    this.page.getByRole('button', { name: `Modifier le rôle de ${name}` });
  readonly dialog = () => this.page.getByRole('dialog');

  async open(): Promise<void> {
    await this.page.goto('/admin/comptes');
  }

  async chooseRole(label: string): Promise<void> {
    await this.dialog().getByTestId('role-select').click();
    await this.page.getByRole('option', { name: label, exact: true }).click();
    await this.dialog().getByTestId('confirm-role').click();
  }
}

export class HealthPage {
  constructor(private readonly page: Page) {}

  readonly summary = () => this.page.getByTestId('health-summary');
  readonly services = () => this.page.getByTestId('service');
  readonly service = (status: 'UP' | 'DOWN' | 'UNKNOWN') =>
    this.page.locator(`[data-testid="service"][data-status="${status}"]`);

  async open(): Promise<void> {
    await this.page.goto('/admin/sante');
  }
}
