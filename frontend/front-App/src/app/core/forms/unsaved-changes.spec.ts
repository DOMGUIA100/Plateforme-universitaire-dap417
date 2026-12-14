import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

import { HasUnsavedChanges, LEAVE_MESSAGE, unsavedChangesGuard } from './unsaved-changes';

describe('unsavedChangesGuard', () => {
  const run = (component: HasUnsavedChanges) =>
    TestBed.runInInjectionContext(() =>
      unsavedChangesGuard(
        component,
        {} as ActivatedRouteSnapshot,
        {} as RouterStateSnapshot,
        {} as RouterStateSnapshot,
      ),
    );

  afterEach(() => vi.restoreAllMocks());

  it('laisse partir sans question quand rien n’est en cours', () => {
    const confirm = vi.spyOn(window, 'confirm');
    expect(run({ hasUnsavedChanges: () => false })).toBe(true);
    expect(confirm).not.toHaveBeenCalled();
  });

  it('demande confirmation quand une saisie serait perdue', () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    expect(run({ hasUnsavedChanges: () => true })).toBe(false);
    expect(confirm).toHaveBeenCalledWith(LEAVE_MESSAGE);
    confirm.mockReturnValue(true);
    expect(run({ hasUnsavedChanges: () => true })).toBe(true);
  });
});
