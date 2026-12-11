import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { PageMetadata } from '../../../core/api/api-models';
import { ResponsiveTable, TableColumn } from './responsive-table';

interface Row {
  id: string;
  label: string;
  amount: number;
}

@Component({
  imports: [ResponsiveTable, TableColumn],
  template: `
    <app-responsive-table
      caption="Paiements"
      [rows]="rows"
      [page]="page()"
      [trackBy]="trackById"
      (pageChange)="requested = $event"
    >
      <ng-template appColumn="Référence" [appColumnOf]="rows" primary let-row>{{ row.label }}</ng-template>
      <ng-template appColumn="Montant" [appColumnOf]="rows" numeric let-row>{{ row.amount }}</ng-template>
    </app-responsive-table>
  `,
})
class Host {
  readonly rows: Row[] = [
    { id: 'a', label: 'PAY-1', amount: 50000 },
    { id: 'b', label: 'PAY-2', amount: 50001 },
  ];
  readonly page = signal<PageMetadata | null>(null);
  readonly trackById = (row: Row) => row.id;
  requested: number | null = null;
}

describe('ResponsiveTable', () => {
  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return { fixture, root: fixture.nativeElement as HTMLElement };
  }

  it('garde la sémantique de tableau (légende, en-têtes, rôles)', async () => {
    const { root } = await render();
    expect(root.querySelector('caption')?.textContent?.trim()).toBe('Paiements');
    expect(root.querySelector('table')?.getAttribute('role')).toBe('table');
    const headers = Array.from(root.querySelectorAll('th')).map((th) => th.textContent?.trim());
    expect(headers).toEqual(['Référence', 'Montant']);
    expect(root.querySelector('th')?.getAttribute('scope')).toBe('col');
  });

  it('affiche une ligne par élément et une étiquette par cellule pour les fiches mobiles', async () => {
    const { root } = await render();
    const rows = root.querySelectorAll('[data-testid="table-row"]');
    expect(rows.length).toBe(2);

    const cells = rows[0].querySelectorAll('td');
    expect(cells[0].classList).toContain('primary');
    expect(cells[0].querySelector('.cell-label')).toBeNull();
    const label = cells[1].querySelector('.cell-label');
    expect(label?.textContent).toBe('Montant');
    expect(label?.getAttribute('aria-hidden')).toBe('true');
    expect(cells[1].classList).toContain('numeric');
  });

  it("n'affiche la pagination que s'il y a plusieurs pages, en français", async () => {
    const { fixture, root } = await render();
    expect(root.querySelector('mat-paginator')).toBeNull();

    fixture.componentInstance.page.set({ size: 20, number: 0, totalElements: 45, totalPages: 3 });
    await fixture.whenStable();
    expect(root.querySelector('mat-paginator')?.textContent).toContain('1 – 20 sur 45');

    const next = root.querySelector<HTMLButtonElement>('button[aria-label="Page suivante"]');
    next?.click();
    expect(fixture.componentInstance.requested).toBe(1);
  });
});
