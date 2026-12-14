import { DOCUMENT } from '@angular/common';
import { Component, DestroyRef, inject, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

export interface Shortcut {
  /** Touche, en minuscule (« v », « r »…). */
  key: string;
  label: string;
  /** Bouton ou lien de la page déclenché par la touche (`data-testid`). Rien ne se passe s'il est absent ou désactivé. */
  target: string;
  /** Question posée avant une action lourde de conséquences. */
  confirm?: string;
}

/** Vrai si la frappe vise une saisie (champ, zone de texte, liste) : les raccourcis ne doivent pas l'intercepter. */
export function isTyping(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) {
    return false;
  }
  return (
    target.isContentEditable ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName) ||
    !!target.closest('[role="listbox"]')
  );
}

/**
 * Amélioration 34 : raccourcis clavier d'une page (l'agent examine beaucoup de dossiers).
 * Ignorés pendant une saisie, avec Ctrl/Alt/Cmd, ou quand une boîte de dialogue est ouverte.
 * « ? » affiche l'aide ; Échap la ferme.
 */
@Component({
  selector: 'app-keyboard-shortcuts',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <button
      mat-button
      type="button"
      class="hint"
      (click)="toggle()"
      [attr.aria-expanded]="open()"
      data-testid="shortcuts-toggle"
    >
      <mat-icon aria-hidden="true">keyboard</mat-icon>
      Raccourcis clavier (?)
    </button>
    @if (open()) {
      <section class="help" aria-label="Raccourcis clavier" data-testid="shortcuts-help">
        <ul>
          @for (shortcut of shortcuts(); track shortcut.key) {
            <li>
              <kbd>{{ shortcut.key.toUpperCase() }}</kbd> {{ shortcut.label }}
            </li>
          }
          <li><kbd>?</kbd> Afficher ou masquer cette aide</li>
        </ul>
        <p class="small">Les raccourcis sont inactifs pendant une saisie.</p>
      </section>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .hint {
      color: var(--mat-sys-on-surface-variant);
    }
    .help {
      margin-top: 8px;
      padding: 12px 16px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
    }
    ul {
      margin: 0;
      padding: 0;
      list-style: none;
      display: grid;
      gap: 6px;
    }
    kbd {
      display: inline-block;
      min-width: 1.6em;
      margin-right: 8px;
      padding: 1px 6px;
      border: 1px solid var(--mat-sys-outline);
      border-radius: 4px;
      text-align: center;
      font: var(--mat-sys-label-large);
    }
    .small {
      margin: 8px 0 0;
      font: var(--mat-sys-body-small);
    }
    @media (pointer: coarse) {
      :host {
        display: none;
      }
    }
  `,
})
export class KeyboardShortcuts {
  readonly shortcuts = input.required<readonly Shortcut[]>();
  protected readonly open = signal(false);
  private readonly document = inject(DOCUMENT);

  constructor() {
    const listener = (event: KeyboardEvent) => this.onKey(event);
    this.document.addEventListener('keydown', listener);
    inject(DestroyRef).onDestroy(() => this.document.removeEventListener('keydown', listener));
  }

  protected toggle(): void {
    this.open.update((value) => !value);
  }

  private onKey(event: KeyboardEvent): void {
    if (
      event.ctrlKey ||
      event.altKey ||
      event.metaKey ||
      event.defaultPrevented ||
      isTyping(event.target)
    ) {
      return;
    }
    if (
      this.document.querySelector(
        '.cdk-overlay-container [role="dialog"], .cdk-overlay-container [role="alertdialog"]',
      )
    ) {
      return;
    }
    if (event.key === '?') {
      event.preventDefault();
      this.toggle();
      return;
    }
    if (event.key === 'Escape' && this.open()) {
      this.open.set(false);
      return;
    }
    const shortcut = this.shortcuts().find((s) => s.key === event.key.toLowerCase());
    if (!shortcut) {
      return;
    }
    const target = this.document.querySelector<HTMLElement>(`[data-testid="${shortcut.target}"]`);
    if (
      !target ||
      target.hasAttribute('disabled') ||
      target.getAttribute('aria-disabled') === 'true'
    ) {
      return;
    }
    event.preventDefault();
    if (shortcut.confirm && !this.document.defaultView?.confirm(shortcut.confirm)) {
      return;
    }
    // Un champ de saisie reçoit le curseur ; un bouton ou un lien est actionné.
    if (isTyping(target)) {
      target.focus();
    } else {
      target.click();
    }
  }
}
