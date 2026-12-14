import { jpegName, needsShrink, shrinkImage, shrinkSize } from './image-shrink';

describe('Réduction des photos (amélioration 30)', () => {
  it('ne réduit que les images lourdes', () => {
    expect(needsShrink({ type: 'image/jpeg', size: 6_000_000 })).toBe(true);
    expect(needsShrink({ type: 'image/png', size: 2_000_000 })).toBe(true);
    expect(needsShrink({ type: 'image/jpeg', size: 800_000 })).toBe(false);
    expect(needsShrink({ type: 'application/pdf', size: 6_000_000 })).toBe(false);
  });

  it('garde les proportions, côté le plus long à 2 000 px', () => {
    expect(shrinkSize(4000, 3000)).toEqual({ width: 2000, height: 1500 });
    expect(shrinkSize(3000, 4000)).toEqual({ width: 1500, height: 2000 });
    expect(shrinkSize(1200, 900)).toEqual({ width: 1200, height: 900 });
    expect(jpegName('IMG_2041.png')).toBe('IMG_2041.jpg');
  });

  it('rend le fichier d’origine quand la réduction est impossible', async () => {
    const big = new File([new Uint8Array(2_000_000)], 'photo.jpg', { type: 'image/jpeg' });
    // Pas de décodage d'image dans l'environnement de test : le fichier est rendu tel quel.
    expect(await shrinkImage(big)).toBe(big);
    const pdf = new File(['%PDF'], 'cni.pdf', { type: 'application/pdf' });
    expect(await shrinkImage(pdf)).toBe(pdf);
  });
});
