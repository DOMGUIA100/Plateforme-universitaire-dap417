import { tabTitle } from './page-title.strategy';

describe('tabTitle', () => {
  it('nomme la page puis l’application', () => {
    expect(tabTitle('Mon dossier', 0)).toBe('Mon dossier · Plateforme universitaire');
    expect(tabTitle(undefined, 0)).toBe('Plateforme universitaire');
  });

  it('préfixe le nombre de notifications non lues, plafonné à 99+', () => {
    expect(tabTitle('Notifications', 2)).toBe('(2) Notifications · Plateforme universitaire');
    expect(tabTitle('Accueil', 150)).toBe('(99+) Accueil · Plateforme universitaire');
  });
});
