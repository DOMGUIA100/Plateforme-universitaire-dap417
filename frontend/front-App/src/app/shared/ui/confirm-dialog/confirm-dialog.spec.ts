import { TestBed } from '@angular/core/testing';

import { Confirmation } from './confirm-dialog';

describe('Confirmation', () => {
  afterEach(() => {
    document.querySelectorAll('.cdk-overlay-container').forEach((node) => (node.innerHTML = ''));
  });

  async function ask(click: 'confirm-ok' | 'confirm-cancel') {
    const answer = TestBed.inject(Confirmation).ask({
      title: 'Valider',
      message: 'Le dossier devient définitif.',
      notified: "L'étudiant est prévenu.",
      definitive: true,
      confirmLabel: 'Valider',
    });
    await new Promise((resolve) => setTimeout(resolve, 50));
    TestBed.tick();
    expect(document.querySelector('[data-testid="confirm-notified"]')?.textContent).toContain(
      "L'étudiant est prévenu.",
    );
    expect(document.querySelector('[data-testid="confirm-definitive"]')).not.toBeNull();
    // « Annuler » a le focus : Entrée ne valide pas par mégarde.
    expect(
      document.querySelector('[data-testid="confirm-cancel"]')?.hasAttribute('cdkfocusinitial'),
    ).toBe(true);
    document.querySelector<HTMLButtonElement>(`[data-testid="${click}"]`)!.click();
    return answer;
  }

  it('résout à vrai quand on confirme', async () => {
    expect(await ask('confirm-ok')).toBe(true);
  });

  it('résout à faux quand on annule', async () => {
    expect(await ask('confirm-cancel')).toBe(false);
  });
});
