import { NgTemplateOutlet } from '@angular/common';
import {
  Component,
  Directive,
  ResourceRef,
  TemplateRef,
  computed,
  contentChild,
  inject,
  input,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatProgressSpinnerModule } from '@angular/material/progress-spinner';

import { isPage } from '../../../core/api/api-models';
import { UserError, toUserError } from '../../../core/errors/user-error';
import { EmptyState } from '../empty-state/empty-state';
import { ErrorReference } from '../error-reference/error-reference';
import { ErrorNextStep } from '../error-next-step/error-next-step';

export type AsyncView = 'loading' | 'error' | 'empty' | 'data';

export interface AsyncDataContext<T> {
  $implicit: T;
}

/**
 * Gabarit des données : `<ng-template [appAsyncData]="maRessource" let-valeur>`.
 * La ressource passée en entrée sert à typer `valeur` (jamais `undefined` ici).
 */
@Directive({ selector: 'ng-template[appAsyncData]' })
export class AsyncData<T> {
  readonly appAsyncData = input.required<ResourceRef<T>>();
  readonly template = inject<TemplateRef<AsyncDataContext<NonNullable<T>>>>(TemplateRef);

  static ngTemplateContextGuard<T>(
    _directive: AsyncData<T>,
    context: unknown,
  ): context is AsyncDataContext<NonNullable<T>> {
    return true;
  }
}

/** Vide si `null`/`undefined`, tableau vide ou page sans contenu. */
export function isEmptyValue(value: unknown): boolean {
  if (value === null || value === undefined) {
    return true;
  }
  if (Array.isArray(value)) {
    return value.length === 0;
  }
  return isPage(value) && value.content.length === 0;
}

/** Choisit l'état à afficher à partir de l'état de la ressource. */
export function asyncViewOf(
  resource: ResourceRef<unknown>,
  isEmpty: (value: unknown) => boolean = isEmptyValue,
): AsyncView {
  const status = resource.status();
  if (status === 'error') {
    return 'error';
  }
  if (!resource.hasValue()) {
    return 'loading';
  }
  return isEmpty(resource.value()) ? 'empty' : 'data';
}

/**
 * Les 4 états de tout écran qui appelle l'API (cahier §11.2, exigence N9) :
 * chargement, données, aucune donnée, erreur avec « Réessayer ».
 *
 * ```html
 * <app-async-state [resource]="demandes" emptyTitle="Aucune demande">
 *   <ng-template [appAsyncData]="demandes" let-page>…</ng-template>
 * </app-async-state>
 * ```
 */
@Component({
  selector: 'app-async-state',
  imports: [
    ErrorNextStep,
    ErrorReference,
    NgTemplateOutlet,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatProgressSpinnerModule,
    EmptyState,
  ],
  templateUrl: './async-state.html',
  styleUrl: './async-state.scss',
})
export class AsyncState<T> {
  readonly resource = input.required<ResourceRef<T>>();
  readonly isEmpty = input<(value: T) => boolean>(isEmptyValue);
  readonly loadingLabel = input('Chargement…');
  readonly emptyIcon = input('inbox');
  readonly emptyTitle = input('Aucune donnée');
  readonly emptyMessage = input('');

  protected readonly dataTemplate = contentChild(AsyncData);

  protected readonly view = computed<AsyncView>(() =>
    asyncViewOf(this.resource(), this.isEmpty() as (value: unknown) => boolean),
  );
  /** Rechargement en arrière-plan : les données restent affichées, une barre fine l'indique. */
  protected readonly refreshing = computed(
    () => this.view() === 'data' && this.resource().isLoading(),
  );
  protected readonly error = computed<UserError | null>(() =>
    this.view() === 'error' ? toUserError(this.resource().error()) : null,
  );

  protected retry(): void {
    this.resource().reload();
  }
}
