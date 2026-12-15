import { decodeJwtPayload, sessionFromAuthResponse } from './auth-api';
import { authResponse } from './auth-testing';

describe('sessionFromAuthResponse', () => {
  it('reprend le compte, le rôle et le nom du jeton ; expire après expiresIn', () => {
    const now = 1_000_000;
    const session = sessionFromAuthResponse(
      authResponse({ email: 'helene.ngo@univ.test', name: 'Hélène NGO', role: 'STUDENT' }),
      now,
    );
    expect(session.userId).toBe('5b1e8c62-3f4a-4d2b-9c1e-7a6b5c4d3e2f');
    expect(session.email).toBe('helene.ngo@univ.test');
    expect(session.displayName).toBe('Hélène NGO'); // accents décodés en UTF-8
    expect(session.role).toBe('STUDENT');
    expect(session.expiresAt).toBe(now + 900_000);
  });

  it("affiche l'adresse e-mail si le jeton n'a pas de nom", () => {
    const session = sessionFromAuthResponse(authResponse({ email: 'amina.manga@univ.test' }));
    expect(session.displayName).toBe('amina.manga@univ.test');
  });

  it('ne plante pas sur un jeton illisible', () => {
    expect(decodeJwtPayload('pas-un-jwt')).toEqual({});
    expect(decodeJwtPayload('a.%%%.c')).toEqual({});
    const session = sessionFromAuthResponse({ ...authResponse({}), accessToken: 'illisible' });
    expect(session.email).toBe('');
  });
});
