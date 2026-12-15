import type { Role } from './pages';

/**
 * Session de test pour le serveur simulé (Prism), posée directement dans l'onglet : l'application
 * n'a plus de comptes ni de boutons de démonstration. Prism vérifie la présence du jeton, pas sa
 * signature : le jeton a le format du contrat (sub, email, role, exp) mais une signature factice,
 * refusée par les vrais services.
 * Les identités sont celles des exemples du contrat d'API.
 */
const USERS: Record<Role, { userId: string; email: string; displayName: string }> = {
  STUDENT: {
    userId: '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f',
    email: 'amina.manga@univ.test',
    displayName: 'Amina MANGA',
  },
  INSCRIPTION_AGENT: {
    userId: '0c4a2e1f-8b7d-4c6e-a5f4-3e2d1c0b9a87',
    email: 'agent.inscriptions@univ.test',
    displayName: 'Paul NDONGO',
  },
  FINANCE_AGENT: {
    userId: '6d5c4b3a-2918-4f7e-8d6c-5b4a39281706',
    email: 'agent.finances@univ.test',
    displayName: 'Brigitte EBOGO',
  },
  ACADEMIC_AGENT: {
    userId: '7e6d5c4b-3a29-4180-9f7e-6d5c4b3a2918',
    email: 'agent.scolarite@univ.test',
    displayName: 'Jean ATANGANA',
  },
  ADMIN: {
    userId: '8f7e6d5c-4b3a-4291-a08f-7e6d5c4b3a29',
    email: 'admin@univ.test',
    displayName: 'Administrateur',
  },
};

/** Page d'accueil de chaque rôle (la même règle que l'application : première entrée du menu). */
export const HOME: Record<Role, string> = {
  STUDENT: '/etudiant',
  INSCRIPTION_AGENT: '/agent/inscriptions',
  FINANCE_AGENT: '/agent/paiements',
  ACADEMIC_AGENT: '/agent/notes',
  ADMIN: '/agent/inscriptions',
};

const b64 = (value: string) =>
  btoa(value).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

export function testSession(role: Role, now = Date.now()) {
  const user = USERS[role];
  const expiresAt = now + 8 * 60 * 60 * 1000;
  const header = b64(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = b64(
    JSON.stringify({
      sub: user.userId,
      email: user.email,
      role,
      iat: Math.floor(now / 1000),
      exp: Math.floor(expiresAt / 1000),
    }),
  );
  const signature = b64('signature-factice-serveur-simule');
  return { ...user, role, accessToken: `${header}.${payload}.${signature}`, expiresAt };
}
