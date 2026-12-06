import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  Directive,
  TemplateRef,
  booleanAttribute,
  computed,
  contentChildren,
  inject,
  input,
  output,
} from '@angular/core';
import { MatPaginatorIntl, MatPaginatorModule, PageEvent } from '@angular/material/paginator';

import { PageMetadata } from '../../../core/api/api-models';
import { FrenchPaginatorIntl } from '../../../core/i18n/french-paginator-intl';

export interface ColumnContext<T> {
  $implicit: T;
}

/**
 * Colonne : `<ng-template appColumn="Statut" [appColumnOf]="lignes" let-ligne>…</ng-template>`.
 * `appColumnOf` reçoit les mêmes lignes que le tableau : il sert seulement à typer `ligne`.
 */
@Directive({ selector: 'ng-template[appColumn]' })
export class TableColumn<T> {
  /** En-tête de colonne, repris comme étiquette sur les fiches mobiles. */
  readonly appColumn = input.required<string>();
  readonly appColumnOf = input<readonly T[] | null | undefined>();
  /** Colonne principale : titre de la fiche sur téléphone. */
  readonly primary = input(false, { transform: booleanAttribute });
  /** Aligne à droite (montants, notes). */
  readonly numeric = input(false, { transform: booleanAttribute });

  readonly template = inject<TemplateRef<ColumnContext<T>>>(TemplateRef);

  static ngTemplateContextGuard<T>(
    _directive: TableColumn<T>,
    context: unknown,
  ): context is ColumnContext<T> {
    return true;
  }
}

/**
 * Tableau sur ordinateur, fiches empilées sous 768 px (cahier §11.2), pagination à 20 lignes.
 * La sémantique de tableau est conservée dans les deux affichages (rôles ARIA explicites).
 */
@Component({
  selector: 'app-responsive-table',
  imports: [NgTemplateOutlet, MatPaginatorModule],
  // Fourni ici et non globalement : la pagination n'est chargée qu'avec les écrans qui l'utilisent.
  providers: [{ provide: MatPaginatorIntl, useClass: FrenchPaginatorIntl }],
  templateUrl: './responsive-table.html',
  styleUrl: './responsive-table.scss',
})
export class ResponsiveTable<T> {
  readonly rows = input.required<readonly T[]>();
  /** Légende du tableau, lue par les lecteurs d'écran (et affichée si `showCaption`). */
  readonly caption = input.required<string>();
  readonly showCaption = input(false, { transform: booleanAttribute });
  /** Identifiant stable d'une ligne, pour le suivi des modifications. */
  readonly trackBy = input<(row: T, index: number) => unknown>((_row, index) => index);
  /** Métadonnées de la page (contrat : `page`). Sans elles, pas de pagination. */
  readonly page = input<PageMetadata | null>(null);

  /** Numéro de la page demandée (à partir de 0). */
  readonly pageChange = output<number>();

  protected readonly columns = contentChildren(TableColumn);
  protected readonly showPaginator = computed(() => {
    const page = this.page();
    return page !== null && page.totalPages > 1;
  });

  protected onPage(event: PageEvent): void {
    this.pageChange.emit(event.pageIndex);
  }
}
