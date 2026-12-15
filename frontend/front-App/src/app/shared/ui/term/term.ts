import { Component, computed, effect, inject, input } from '@angular/core';
import { MatTooltip } from '@angular/material/tooltip';

import { GLOSSARY, GlossaryKey } from '../../domain/glossary';

/**
 * Point 15 : mot du métier souligné en pointillés ; sa définition s'affiche au survol ou au focus
 * (et est lue par les lecteurs d'écran). Le texte affiché reste celui de la page.
 */
@Component({
  selector: 'app-term',
  hostDirectives: [MatTooltip],
  template: `<ng-content />`,
  host: {
    tabindex: '0',
    class: 'term',
    '[attr.data-term]': 'key()',
  },
  styles: `
    :host {
      text-decoration: underline dotted;
      text-underline-offset: 3px;
      cursor: help;
    }
    :host(:focus-visible) {
      outline: 2px solid var(--mat-sys-primary);
      outline-offset: 2px;
      border-radius: 2px;
    }
  `,
})
export class Term {
  readonly key = input.required<GlossaryKey>();
  protected readonly definition = computed(() => GLOSSARY[this.key()].text);

  constructor() {
    const tooltip = inject(MatTooltip);
    tooltip.showDelay = 200;
    effect(() => (tooltip.message = this.definition()));
  }
}
