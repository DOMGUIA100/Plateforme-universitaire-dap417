import { TestBed } from '@angular/core/testing';
import { MatDialog } from '@angular/material/dialog';
import { of } from 'rxjs';

import { UploadConfirm } from './upload-confirm';

describe('UploadConfirm', () => {
  function setup(answer: boolean | undefined) {
    const open = vi.fn(() => ({ afterClosed: () => of(answer) }));
    TestBed.configureTestingModule({ providers: [{ provide: MatDialog, useValue: { open } }] });
    return { service: TestBed.inject(UploadConfirm), open };
  }

  it('demande confirmation pour un fichier acceptable', async () => {
    const { service, open } = setup(true);
    expect(await service.confirm('CNI', new File(['%PDF'], 'cni.pdf', { type: 'application/pdf' }))).toBe(true);
    expect(open).toHaveBeenCalledTimes(1);
  });

  it("n'envoie rien si l'étudiant ferme ou choisit un autre fichier", async () => {
    const { service } = setup(undefined);
    expect(await service.confirm('CNI', new File(['%PDF'], 'cni.pdf', { type: 'application/pdf' }))).toBe(false);
  });

  it("laisse passer sans boîte un fichier refusé d'avance : l'erreur s'affiche à l'envoi", async () => {
    const { service, open } = setup(false);
    expect(await service.confirm('CNI', new File(['x'], 'cni.gif', { type: 'image/gif' }))).toBe(true);
    expect(open).not.toHaveBeenCalled();
  });
});
