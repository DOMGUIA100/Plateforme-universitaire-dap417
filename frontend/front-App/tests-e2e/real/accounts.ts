import { APIRequestContext, Page, expect } from '@playwright/test';

/**
 * Comptes des tests sur la pile réelle. Il n'existe plus de comptes de démonstration :
 * - l'administrateur est celui de la pile (AUTH_ADMIN_EMAIL / AUTH_ADMIN_PASSWORD du service),
 *   passé aux tests par REAL_ADMIN_EMAIL et REAL_ADMIN_PASSWORD ;
 * - chaque agent de test s'inscrit comme un étudiant, puis l'administrateur lui donne son rôle,
 *   exactement comme en exploitation (« Comptes et rôles »).
 */
declare const process: { env: Record<string, string | undefined> };

export const ADMIN = {
  email: process.env['REAL_ADMIN_EMAIL'] ?? '',
  password: process.env['REAL_ADMIN_PASSWORD'] ?? '',
};

export type AgentRole = 'INSCRIPTION_AGENT' | 'FINANCE_AGENT' | 'ACADEMIC_AGENT';

const AGENTS: Record<AgentRole, { email: string; firstName: string; lastName: string }> = {
  INSCRIPTION_AGENT: { email: 'e2e.inscriptions@univ.test', firstName: 'Paul', lastName: 'NDONGO' },
  FINANCE_AGENT: { email: 'e2e.finances@univ.test', firstName: 'Brigitte', lastName: 'EBOGO' },
  ACADEMIC_AGENT: { email: 'e2e.scolarite@univ.test', firstName: 'Jean', lastName: 'ATANGANA' },
};
const AGENT_PASSWORD = 'AgentE2e-2026!';

export function requireAdmin(): void {
  if (!ADMIN.email || !ADMIN.password) {
    throw new Error(
      'REAL_ADMIN_EMAIL et REAL_ADMIN_PASSWORD sont requis : identifiants de l’administrateur de la pile.',
    );
  }
}

async function tokenOf(
  request: APIRequestContext,
  email: string,
  password: string,
): Promise<string> {
  const response = await request.post('/api/auth/login', { data: { email, password } });
  expect(response.status(), `connexion de ${email}`).toBe(200);
  return (await response.json()).accessToken;
}

/** Crée l'agent s'il n'existe pas (inscription), puis l'administrateur lui donne son rôle. */
export async function ensureAgent(request: APIRequestContext, role: AgentRole) {
  requireAdmin();
  const agent = AGENTS[role];
  const registered = await request.post('/api/auth/register', {
    data: { ...agent, password: AGENT_PASSWORD },
  });
  expect([201, 409], `inscription de ${agent.email}`).toContain(registered.status());
  const admin = await tokenOf(request, ADMIN.email, ADMIN.password);
  const headers = { Authorization: `Bearer ${admin}` };
  const found = await request.get(`/api/auth/users?q=${encodeURIComponent(agent.email)}`, {
    headers,
  });
  expect(found.status()).toBe(200);
  const user = (await found.json()).content.find(
    (item: { email: string }) => item.email === agent.email,
  );
  expect(user, `compte ${agent.email}`).toBeTruthy();
  if (user.role !== role) {
    const changed = await request.patch(`/api/auth/users/${user.id}/role`, {
      data: { role },
      headers,
    });
    expect(changed.status(), `rôle de ${agent.email}`).toBe(200);
  }
  return {
    email: agent.email,
    password: AGENT_PASSWORD,
    name: `${agent.firstName} ${agent.lastName}`,
  };
}

/** Vraie connexion par le formulaire (page de connexion déjà ouverte ou non). */
export async function signInWith(page: Page, email: string, password: string): Promise<void> {
  if (!new URL(page.url()).pathname.startsWith('/connexion')) {
    await page.goto('/connexion');
  }
  await page.getByLabel('Adresse e-mail').fill(email);
  await page.getByLabel('Mot de passe', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Se connecter' }).click();
  await page.waitForURL((url) => !url.pathname.startsWith('/connexion'));
}

export async function signInAsAgent(page: Page, request: APIRequestContext, role: AgentRole) {
  const agent = await ensureAgent(request, role);
  await signInWith(page, agent.email, agent.password);
  return agent;
}
