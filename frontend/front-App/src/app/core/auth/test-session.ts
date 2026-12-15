import { Role } from './role';
import { Session } from './session.service';

/**
 * Sessions fictives pour les tests unitaires (aucun compte, aucun mot de passe : l'application
 * n'a plus de comptes de démonstration). Les identifiants reprennent les exemples du contrat d'API,
 * que renvoie aussi le serveur simulé (Prism).
 */
const TEST_USERS: Record<Role, { userId: string; email: string; displayName: string }> = {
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

const TEST_DURATION_MS = 8 * 60 * 60 * 1000;

export function testSession(role: Role, now: number = Date.now()): Session {
  const user = TEST_USERS[role];
  return {
    ...user,
    role,
    accessToken: `test-${role.toLowerCase()}`,
    expiresAt: now + TEST_DURATION_MS,
  };
}
