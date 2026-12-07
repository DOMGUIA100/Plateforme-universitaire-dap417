import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('accepte un chemin interne', () => {
    expect(safeReturnUrl('/etudiant/paiements')).toBe('/etudiant/paiements');
  });

  it('refuse une adresse externe, vide, ou les pages de connexion', () => {
    expect(safeReturnUrl('//pirate.example')).toBeNull();
    expect(safeReturnUrl('/\\pirate.example')).toBeNull();
    expect(safeReturnUrl('https://pirate.example')).toBeNull();
    expect(safeReturnUrl('/connexion')).toBeNull();
    expect(safeReturnUrl('/inscription')).toBeNull();
    expect(safeReturnUrl(undefined)).toBeNull();
  });
});
