/**
 * Amélioration 30 : une photo prise au téléphone dépasse souvent 5 Mo. Avant l'envoi, les images JPEG/PNG
 * trop lourdes sont réduites dans le navigateur (côté le plus long 2 000 px, JPEG qualité 0,85) :
 * le document reste lisible et l'étudiant n'a rien à faire. Les PDF ne sont jamais modifiés.
 */
export const SHRINK_ABOVE_BYTES = 1.5 * 1024 * 1024;
export const MAX_SIDE_PX = 2000;
const QUALITY = 0.85;

export function needsShrink(file: Pick<File, 'type' | 'size'>): boolean {
  return (
    (file.type === 'image/jpeg' || file.type === 'image/png') && file.size > SHRINK_ABOVE_BYTES
  );
}

/** Dimensions réduites en gardant les proportions ; inchangées si l'image est déjà assez petite. */
export function shrinkSize(
  width: number,
  height: number,
  maxSide = MAX_SIDE_PX,
): { width: number; height: number } {
  const ratio = Math.min(1, maxSide / Math.max(width, height));
  return { width: Math.round(width * ratio), height: Math.round(height * ratio) };
}

/** « IMG_2041.png » → « IMG_2041.jpg ». */
export function jpegName(name: string): string {
  return name.replace(/\.[^.]+$/, '') + '.jpg';
}

/**
 * Renvoie l'image réduite, ou le fichier d'origine si la réduction est inutile, impossible (navigateur ancien)
 * ou sans gain.
 */
export async function shrinkImage(file: File): Promise<File> {
  if (
    !needsShrink(file) ||
    typeof createImageBitmap !== 'function' ||
    typeof document === 'undefined'
  ) {
    return file;
  }
  try {
    const bitmap = await createImageBitmap(file);
    const { width, height } = shrinkSize(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) {
      return file;
    }
    // Fond blanc : un PNG transparent ne devient pas noir en JPEG.
    context.fillStyle = '#fff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', QUALITY),
    );
    if (!blob || blob.size >= file.size) {
      return file;
    }
    return new File([blob], jpegName(file.name), {
      type: 'image/jpeg',
      lastModified: file.lastModified,
    });
  } catch {
    return file;
  }
}
