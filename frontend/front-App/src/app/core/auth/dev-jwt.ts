import { Session } from './session.service';

/**
 * Clé HS256 de développement, identique à la valeur par défaut de `JWT_SECRET`
 * dans les services (application.yml, docker-compose). Elle n'existe que pour la
 * connexion de démonstration : en production, le jeton vient de `POST /api/auth/login` (M1)
 * et la vraie clé n'est jamais connue du navigateur.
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
 * Accepté par les vrais services en développement ; le serveur simulé l'accepte aussi.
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
