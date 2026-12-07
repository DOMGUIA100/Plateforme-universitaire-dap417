/** Aides de test : jetons et réponses de connexion factices (jamais utilisées par l'application). */
import { AuthResponse } from './auth-api';

/** Jeton au format JWT (la signature n'est pas vérifiée par le navigateur). */
export function fakeJwt(claims: Record<string, unknown>): string {
  const encode = (value: unknown) => {
    const bytes = new TextEncoder().encode(JSON.stringify(value));
    let binary = '';
    bytes.forEach((b) => (binary += String.fromCharCode(b)));
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  return `${encode({ alg: 'RS256', kid: 'test' })}.${encode(claims)}.signature`;
}

export function authResponse(claims: Record<string, unknown>, overrides: Partial<AuthResponse> = {}): AuthResponse {
  return {
    accessToken: fakeJwt(claims),
    tokenType: 'Bearer',
    expiresIn: 900,
    role: 'STUDENT',
    userId: '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f',
    ...overrides,
  };
}
