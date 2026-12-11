import { Session } from './session.service';

/**
 * Clé HS256 de développement, utilisée seulement avec le serveur simulé (Prism), qui ne vérifie
 * pas la signature. Les vrais services n'acceptent que les jetons RS256 du service Authentification
 * (`POST /api/auth/login`) : un jeton signé avec cette clé y est refusé (401).
 */
export const DEV_JWT_SECRET = 'local-demo-secret-change-this-to-at-least-32-bytes';

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  bytes.forEach((byte) => (binary += String.fromCharCode(byte)));
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function encodeJson(value: unknown): string {
  return base64Url(new TextEncoder().encode(JSON.stringify(value)));
}

/**
 * Jeton signé avec les claims du contrat (CONVENTIONS §2) : `sub`, `email`, `role`, `iat`, `exp`.
 * Pour le serveur simulé et les tests uniquement.
 */
export async function signDevToken(
  session: Pick<Session, 'userId' | 'email' | 'role' | 'expiresAt'>,
  secret: string = DEV_JWT_SECRET,
  now: number = Date.now(),
): Promise<string> {
  const header = encodeJson({ alg: 'HS256', typ: 'JWT' });
  const payload = encodeJson({
    sub: session.userId,
    email: session.email,
    role: session.role,
    iat: Math.floor(now / 1000),
    exp: Math.floor(session.expiresAt / 1000),
  });
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign(
    'HMAC',
    key,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${base64Url(new Uint8Array(signature))}`;
}
