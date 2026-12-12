import { Component, input, isDevMode } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

/**
 * Écran pas encore livré : explique simplement à l'utilisateur ce qu'il peut faire en attendant.
 * Le responsable et les routes de l'API ne s'affichent qu'en développement.
 * Les entrées sont alimentées par les `data` de la route (withComponentInputBinding).
 */
@Component({
  selector: 'app-page-placeholder',
  imports: [MatButtonModule, MatIconModule, RouterLink],
  template: `
    <h1 class="title">{{ heading() }}</h1>
    <section class="card" aria-labelledby="titre-bientot" data-testid="coming-soon">
      <mat-icon aria-hidden="true">schedule</mat-icon>
      <div>
        <h2 id="titre-bientot" class="lead">Bientôt disponible</h2>
        <p>{{ message() }}</p>
        @if (alternative(); as alt) {
          <a mat-flat-button [routerLink]="alt.link">{{ alt.label }}</a>
        }
      </div>
    </section>
    @if (devMode) {
      <section class="card dev" aria-label="Informations pour l'équipe">
        <mat-icon aria-hidden="true">construction</mat-icon>
        <div>
          <p>Écran en cours de réalisation — responsable : {{ owner() }}.</p>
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
    }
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
      margin-bottom: 16px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container);
      color: var(--mat-sys-on-surface);
    }
    .dev {
      background: transparent;
      border: 1px dashed var(--mat-sys-outline-variant);
      font: var(--mat-sys-body-small);
    }
    .lead {
      margin: 0 0 8px;
      font: var(--mat-sys-title-medium);
    }
    code {
      word-break: break-word;
    }
  `,
})
export class PagePlaceholder {
  protected readonly devMode = isDevMode();
  readonly heading = input('');
  readonly owner = input('');
  readonly message = input('');
  readonly alternative = input<{ label: string; link: string } | null>(null);
  readonly apis = input<readonly string[]>([]);
}
