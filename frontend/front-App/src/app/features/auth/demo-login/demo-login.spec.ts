import { safeReturnUrl } from './demo-login';

describe('safeReturnUrl', () => {
  it('accepte un chemin interne', () => {
    expect(safeReturnUrl('/etudiant/paiements')).toBe('/etudiant/paiements');
  });

  it('refuse une adresse externe ou vide', () => {
    expect(safeReturnUrl('//pirate.example')).toBeNull();
    expect(safeReturnUrl('https://pirate.example')).toBeNull();
    expect(safeReturnUrl('/connexion')).toBeNull();
    expect(safeReturnUrl(undefined)).toBeNull();
  });
});
