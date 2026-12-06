import { HttpErrorResponse } from '@angular/common/http';
import { Component, ResourceRef, resource, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AsyncData, AsyncState, isEmptyValue } from './async-state';

type Outcome = { kind: 'value'; value: string[] } | { kind: 'error'; status: number } | { kind: 'pending' };

/** Hôte de test : une ressource dont on contrôle le résultat de chaque chargement. */
@Component({
  imports: [AsyncState, AsyncData],
  template: `
    <app-async-state [resource]="items" emptyTitle="Aucune pièce" emptyMessage="Déposez une pièce.">
      <button type="button" emptyAction data-testid="empty-action">Déposer</button>
      <ng-template [appAsyncData]="items" let-list>
        <ul>
          @for (item of list; track item) {
            <li data-testid="item">{{ item }}</li>
          }
        </ul>
      </ng-template>
    </app-async-state>
  `,
})
class Host {
  readonly outcome = signal<Outcome>({ kind: 'pending' });
  loads = 0;
  readonly items: ResourceRef<string[] | undefined> = resource({
    params: () => this.outcome(),
    loader: ({ params }) => {
      this.loads++;
      if (params.kind === 'pending') {
        return new Promise<string[]>(() => undefined);
      }
      if (params.kind === 'error') {
        return Promise.reject(new HttpErrorResponse({ status: params.status }));
      }
      return Promise.resolve(params.value);
    },
  });
}

describe('AsyncState', () => {
  let fixture: ComponentFixture<Host>;
  let root: HTMLElement;

  async function settle(): Promise<void> {
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    await fixture.whenStable();
  }

  beforeEach(async () => {
    fixture = TestBed.createComponent(Host);
    root = fixture.nativeElement;
    fixture.detectChanges();
  });

  const testId = (id: string) => root.querySelector(`[data-testid="${id}"]`);

  it('affiche un indicateur de chargement accessible', async () => {
    fixture.detectChanges();
    const loading = testId('state-loading');
    expect(loading).not.toBeNull();
    expect(loading?.getAttribute('role')).toBe('status');
    expect(loading?.textContent).toContain('Chargement…');
  });

  it('affiche les données avec le gabarit fourni', async () => {
    fixture.componentInstance.outcome.set({ kind: 'value', value: ['CNI', 'Photo'] });
    await settle();
    expect(Array.from(root.querySelectorAll('[data-testid="item"]')).map((li) => li.textContent)).toEqual([
      'CNI',
      'Photo',
    ]);
    expect(testId('state-loading')).toBeNull();
  });

  it("affiche l'état vide, distinct d'une erreur, avec son action", async () => {
    fixture.componentInstance.outcome.set({ kind: 'value', value: [] });
    await settle();
    expect(testId('state-empty')?.textContent).toContain('Aucune pièce');
    expect(testId('empty-action')).not.toBeNull();
    expect(testId('state-error')).toBeNull();
  });

  it('affiche une erreur lisible et recharge sur « Réessayer »', async () => {
    fixture.componentInstance.outcome.set({ kind: 'error', status: 503 });
    await settle();

    const error = testId('state-error');
    expect(error?.getAttribute('role')).toBe('alert');
    expect(error?.textContent).toContain("votre dossier n'a pas été modifié");

    const loadsBefore = fixture.componentInstance.loads;
    (testId('retry') as HTMLButtonElement).click();
    await settle();
    expect(fixture.componentInstance.loads).toBe(loadsBefore + 1);
  });

  it('ne propose pas « Réessayer » quand cela ne peut pas aboutir (403)', async () => {
    fixture.componentInstance.outcome.set({ kind: 'error', status: 403 });
    await settle();
    expect(testId('state-error')?.textContent).toContain('Accès refusé');
    expect(testId('retry')).toBeNull();
  });
});

describe('isEmptyValue', () => {
  it('reconnaît les valeurs vides du contrat', () => {
    expect(isEmptyValue(null)).toBe(true);
    expect(isEmptyValue([])).toBe(true);
    expect(isEmptyValue({ content: [], page: { size: 20, number: 0, totalElements: 0, totalPages: 0 } })).toBe(
      true,
    );
    expect(isEmptyValue(['x'])).toBe(false);
    expect(isEmptyValue({ count: 0 })).toBe(false);
  });
});
