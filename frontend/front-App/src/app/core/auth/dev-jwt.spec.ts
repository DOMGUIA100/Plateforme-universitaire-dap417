import { DEV_JWT_SECRET, signDevToken } from './dev-jwt';

function decode(part: string): Record<string, unknown> {
  const base64 = part.replace(/-/g, '+').replace(/_/g, '/');
  return JSON.parse(atob(base64.padEnd(Math.ceil(base64.length / 4) * 4, '=')));
}

describe('signDevToken', () => {
  const session = {
    userId: '5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f',
    email: 'amina.manga@univ.test',
    role: 'STUDENT' as const,
    expiresAt: Date.parse('2026-12-06T20:00:00Z'),
  };

  it('porte les claims du contrat', async () => {
    const token = await signDevToken(session, DEV_JWT_SECRET, Date.parse('2026-12-06T12:00:00Z'));
    const [header, payload] = token.split('.');
    expect(decode(header)).toEqual({ alg: 'HS256', typ: 'JWT' });
    expect(decode(payload)).toEqual({
      sub: session.userId,
      email: session.email,
      role: 'STUDENT',
      iat: Date.parse('2026-12-06T12:00:00Z') / 1000,
      exp: session.expiresAt / 1000,
    });
  });

  it('produit une signature HS256 vérifiable avec la clé de développement', async () => {
    const token = await signDevToken(session);
    const [header, payload, signature] = token.split('.');
    const key = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(DEV_JWT_SECRET),
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['verify'],
    );
    const raw = atob(signature.replace(/-/g, '+').replace(/_/g, '/').padEnd(44, '='));
    const bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
    const valid = await crypto.subtle.verify(
      'HMAC',
      key,
      bytes,
      new TextEncoder().encode(`${header}.${payload}`),
    );
    expect(valid).toBe(true);
  });
});
