import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

/**
 * Écran provisoire : indique quel membre livre l'écran et quelles routes de l'API il consomme.
 * Les entrées sont alimentées par les `data` de la route (withComponentInputBinding).
 */
@Component({
  selector: 'app-page-placeholder',
  imports: [MatIconModule],
  template: `
    <h1 class="title">{{ heading() }}</h1>
    <section class="card" aria-label="Écran en cours de réalisation">
      <mat-icon aria-hidden="true">construction</mat-icon>
      <div>
        <p class="lead">Écran en cours de réalisation — responsable : {{ owner() }}.</p>
        @if (apis().length) {
          <p>Routes de l'API utilisées :</p>
          <ul>
            @for (api of apis(); track api) {
              <li><code>{{ api }}</code></li>
            }
          </ul>
        }
      </div>
    </section>
  `,
  styles: `
    .title {
      font: var(--mat-sys-headline-small);
      margin: 0 0 16px;
    }
    .card {
      display: flex;
      gap: 16px;
      padding: 16px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }
    .lead {
      margin-top: 0;
      font: var(--mat-sys-title-medium);
    }
    code {
      word-break: break-word;
    }
  `,
})
export class PagePlaceholder {
  readonly heading = input('');
  readonly owner = input('');
  readonly apis = input<readonly string[]>([]);
}
