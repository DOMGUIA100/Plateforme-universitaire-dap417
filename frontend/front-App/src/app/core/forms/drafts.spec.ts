import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { demoSession } from '../auth/demo-session';
import { SessionService } from '../auth/session.service';
import { DRAFT_MAX_AGE_MS, FormDrafts } from './drafts';
import { keepDraftOnExpiry } from './keep-draft';
import { HasUnsavedChanges, unsavedChangesGuard } from './unsaved-changes';

@Component({ template: '' })
class Editor {
  text = '';
  readonly restored = keepDraftOnExpiry<string>(
    'note',
    () => this.text || null,
    (value) => {
      this.text = value;
    },
  );
}

const microtask = () => new Promise((resolve) => setTimeout(resolve));

describe('FormDrafts (point 3)', () => {
  beforeEach(() => sessionStorage.clear());

  it('la saisie en cours est gardée à l’expiration, puis rendue une seule fois au même compte', async () => {
    const session = TestBed.inject(SessionService);
    session.start(demoSession('STUDENT'));
    const first = TestBed.createComponent(Editor);
    first.componentInstance.text = 'Bonjour, voici ma pièce corrigée.';
    TestBed.inject(FormDrafts).saveAllForExpiry();
    first.destroy();

    const again = TestBed.createComponent(Editor);
    await microtask();
    expect(again.componentInstance.text).toBe('Bonjour, voici ma pièce corrigée.');
    expect(again.componentInstance.restored()).toBe(true);

    const third = TestBed.createComponent(Editor);
    await microtask();
    expect(third.componentInstance.text).toBe('');
  });

  it('un autre compte sur le même onglet ne voit pas le brouillon', async () => {
    const session = TestBed.inject(SessionService);
    session.start(demoSession('STUDENT'));
    const editor = TestBed.createComponent(Editor);
    editor.componentInstance.text = 'Secret';
    TestBed.inject(FormDrafts).saveAllForExpiry();
    editor.destroy();
    session.start(demoSession('INSCRIPTION_AGENT'));
    const other = TestBed.createComponent(Editor);
    await microtask();
    expect(other.componentInstance.text).toBe('');
  });

  it('un brouillon trop ancien ou illisible n’est pas proposé ; un stockage plein ne casse rien', () => {
    const drafts = TestBed.inject(FormDrafts);
    sessionStorage.setItem(
      'dap417.draft.k',
      JSON.stringify({ value: 'vieux', savedAt: Date.now() - DRAFT_MAX_AGE_MS - 1 }),
    );
    expect(drafts.take('k')).toBeNull();
    sessionStorage.setItem('dap417.draft.k', '{pas du json');
    expect(drafts.take('k')).toBeNull();
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('QuotaExceededError');
    });
    expect(() => drafts.store('k', 'x')).not.toThrow();
    full.mockRestore();
  });

  it('pendant la sortie forcée, « Quitter sans enregistrer ? » n’est pas demandé', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    const dirty: HasUnsavedChanges = { hasUnsavedChanges: () => true };
    const guard = () =>
      TestBed.runInInjectionContext(() =>
        unsavedChangesGuard(dirty, null as never, null as never, null as never),
      );
    expect(guard()).toBe(false);
    TestBed.inject(FormDrafts).saveAllForExpiry();
    expect(guard()).toBe(true);
    TestBed.inject(FormDrafts).expiryHandled();
    expect(guard()).toBe(false);
    expect(confirm).toHaveBeenCalledTimes(2);
    confirm.mockRestore();
  });
});
