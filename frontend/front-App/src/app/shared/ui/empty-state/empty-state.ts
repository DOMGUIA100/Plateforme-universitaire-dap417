import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * État « aucune donnée » : volontairement distinct d'une erreur (cahier §11.2).
 * Une action (bouton ou lien) peut être projetée pour indiquer quoi faire ensuite.
 */
@Component({
  selector: 'app-empty-state',
  imports: [MatIconModule],
  template: `
    <mat-icon class="icon" aria-hidden="true">{{ icon() }}</mat-icon>
    <p class="title">{{ title() }}</p>
    @if (message()) {
      <p class="message">{{ message() }}</p>
    }
    <div class="actions"><ng-content /></div>
  `,
  styles: `
    :host {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 4px;
      padding: 32px 16px;
      text-align: center;
      border: 1px dashed var(--mat-sys-outline-variant);
      border-radius: 12px;
    }
    .icon {
      width: 40px;
      height: 40px;
      font-size: 40px;
      color: var(--mat-sys-on-surface-variant);
    }
    .title {
      margin: 8px 0 0;
      font: var(--mat-sys-title-medium);
    }
    .message {
      margin: 0;
      max-width: 48ch;
      color: var(--mat-sys-on-surface-variant);
    }
    .actions:not(:empty) {
      margin-top: 12px;
    }
  `,
})
export class EmptyState {
  readonly icon = input('inbox');
  readonly title = input.required<string>();
  readonly message = input('');
}
