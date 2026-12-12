import { Component, input, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

/**
 * Référence d'une erreur (identifiant de corrélation, N3) avec un bouton « Copier »
 * et une phrase qui dit à l'utilisateur quoi en faire.
 */
@Component({
  selector: 'app-error-reference',
  imports: [MatButtonModule, MatIconModule],
  template: `
    <p class="reference">
      <span data-testid="error-reference">Référence : <code>{{ id() }}</code></span>
      <button mat-button type="button" class="copy" (click)="copy()" data-testid="copy-reference">
        <mat-icon aria-hidden="true">{{ copied() ? 'check' : 'content_copy' }}</mat-icon>
        {{ copied() ? 'Copiée' : 'Copier' }}
      </button>
    </p>
    <p class="help">Si le problème persiste, communiquez cette référence au service concerné : elle permet de retrouver votre demande.</p>
    <span class="visually-hidden" aria-live="polite">{{ copied() ? 'Référence copiée.' : '' }}</span>
  `,
  styles: `
    :host {
      display: block;
    }
    .reference {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px 8px;
      margin: 4px 0 0;
      font: var(--mat-sys-body-small);
    }
    code {
      word-break: break-all;
    }
    .copy {
      min-height: 32px;
    }
    .help {
      margin: 0;
      font: var(--mat-sys-body-small);
    }
  `,
})
export class ErrorReference {
  readonly id = input.required<string>();
  protected readonly copied = signal(false);

  protected async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.id());
      this.copied.set(true);
      setTimeout(() => this.copied.set(false), 3000);
    } catch {
      // Presse-papiers indisponible (navigateur ancien, page non sécurisée) : la référence reste lisible.
    }
  }
}
