import { StudentDocument, checkDocumentFile, compliantCount, formatSize, latestByType } from './documents';

const file = (size: number, type: string) => new File([new Uint8Array(size)], 'piece', { type });

const doc = (docType: StudentDocument['docType'], uploadedAt: string, complianceStatus: StudentDocument['complianceStatus']): StudentDocument => ({
  id: `${docType}-${uploadedAt}`,
  docType,
  originalFilename: 'piece.pdf',
  mimeType: 'application/pdf',
  sizeBytes: 1000,
  complianceStatus,
  uploadedAt,
});

describe('pièces justificatives', () => {
  it('accepte PDF, JPEG et PNG jusqu’à 5 Mo, refuse le reste avec un message', () => {
    expect(checkDocumentFile(file(1000, 'application/pdf'))).toBeNull();
    expect(checkDocumentFile(file(1000, 'image/png'))).toBeNull();
    expect(checkDocumentFile(file(1000, 'image/gif'))).toContain('PDF, JPEG et PNG');
    expect(checkDocumentFile(file(5 * 1024 * 1024 + 1, 'image/jpeg'))).toContain('5 Mo');
    expect(checkDocumentFile(file(0, 'application/pdf'))).toBe('Le fichier est vide.');
  });

  it('retient la pièce la plus récente de chaque type pour la complétude', () => {
    const documents = [
      doc('CNI', '2026-12-01T09:00:00Z', 'NON_CONFORME'),
      doc('CNI', '2026-12-02T09:00:00Z', 'CONFORME'),
      doc('PHOTO', '2026-12-01T09:00:00Z', 'EN_ATTENTE'),
    ];
    expect(latestByType(documents).get('CNI')?.complianceStatus).toBe('CONFORME');
    expect(compliantCount(documents)).toBe(1);
  });

  it('affiche les tailles en Ko et en Mo', () => {
    expect(formatSize(245_760)).toBe('240 Ko');
    expect(formatSize(1_572_864)).toBe('1,5 Mo');
  });
});
