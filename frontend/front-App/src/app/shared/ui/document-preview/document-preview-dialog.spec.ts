import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { DocumentDownloader } from '../../domain/documents';
import { DocumentPreviewData, DocumentPreviewDialog } from './document-preview-dialog';

describe('DocumentPreviewDialog', () => {
  async function render(data: DocumentPreviewData, fetch: () => Promise<Blob>) {
    const close = vi.fn();
    URL.createObjectURL = vi.fn(() => 'blob:apercu');
    URL.revokeObjectURL = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
        { provide: DocumentDownloader, useValue: { fetch, download: vi.fn(), isDownloading: () => false } },
      ],
    });
    const fixture = TestBed.createComponent(DocumentPreviewDialog);
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    return { fixture, close, root: fixture.nativeElement as HTMLElement };
  }

  const photo = { id: 'd1', originalFilename: 'photo.png', mimeType: 'image/png' as const };

  it('affiche une image et permet de la marquer conforme', async () => {
    const { root, close } = await render(
      { document: photo, label: "Photo d'identité", canReview: true },
      () => Promise.resolve(new Blob(['x'], { type: 'image/png' })),
    );
    expect(root.querySelector('[data-testid="preview-image"]')?.getAttribute('alt')).toBe(
      "Aperçu : Photo d'identité",
    );
    root.querySelector<HTMLButtonElement>('[data-testid="preview-accept"]')!.click();
    expect(close).toHaveBeenCalledWith('CONFORME');
  });

  it('montre un PDF dans un cadre, sans boutons de décision une fois le dossier clos', async () => {
    const { root } = await render(
      {
        document: { ...photo, mimeType: 'application/pdf' as const },
        label: 'Relevé de notes',
        canReview: false,
      },
      () => Promise.resolve(new Blob(['%PDF'], { type: 'application/pdf' })),
    );
    expect(root.querySelector('[data-testid="preview-pdf"]')).not.toBeNull();
    expect(root.querySelector('[data-testid="preview-accept"]')).toBeNull();
  });

  it('explique une erreur de chargement', async () => {
    const { root } = await render({ document: photo, label: 'Photo', canReview: true }, () =>
      Promise.reject(new Error('réseau')),
    );
    expect(root.querySelector('[data-testid="preview-error"]')).not.toBeNull();
  });
});
