import { TestBed } from '@angular/core/testing';
import { MAT_DIALOG_DATA, MatDialogRef } from '@angular/material/dialog';

import { documentRefusalReasons } from '../../domain/reasons';
import { ReasonDialog, ReasonDialogData } from './reason-dialog';

describe('ReasonDialog', () => {
  async function render(data: ReasonDialogData) {
    const close = vi.fn();
    TestBed.configureTestingModule({
      providers: [
        { provide: MAT_DIALOG_DATA, useValue: data },
        { provide: MatDialogRef, useValue: { close } },
      ],
    });
    const fixture = TestBed.createComponent(ReasonDialog);
    await fixture.whenStable();
    return { fixture, close, root: fixture.nativeElement as HTMLElement };
  }

  it('remplit le motif avec un motif type, que l’agent peut compléter', async () => {
    const presets = documentRefusalReasons('PHOTO');
    const { fixture, close, root } = await render({
      title: 'Refuser',
      message: 'Indiquez ce qui ne va pas.',
      confirmLabel: 'Refuser la pièce',
      presets,
    });
    const buttons = root.querySelectorAll<HTMLButtonElement>('[data-testid="reason-preset"]');
    expect(buttons[0].textContent).toContain('Photo non conforme');
    buttons[0].click();
    await fixture.whenStable();

    const input = root.querySelector<HTMLTextAreaElement>('[data-testid="reason-input"]')!;
    expect(input.value).toBe(presets[0].text);
    expect(buttons[0].getAttribute('aria-pressed')).toBe('true');

    root.querySelector<HTMLButtonElement>('[data-testid="reason-confirm"]')!.click();
    expect(close).toHaveBeenCalledWith(presets[0].text);
  });

  it("n'affiche pas de motifs types quand aucun n'est fourni", async () => {
    const { root } = await render({ title: 'Rejeter', message: '…', confirmLabel: 'Rejeter' });
    expect(root.querySelector('[data-testid="reason-preset"]')).toBeNull();
  });

  it('propose les motifs propres à la pièce avant les motifs communs', () => {
    expect(documentRefusalReasons('CNI')[0].label).toBe('Expirée');
    expect(documentRefusalReasons('BACCALAUREAT')[0].label).toBe('Illisible ou flou');
  });
});
