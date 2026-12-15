import { Component, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import type { UserError } from '../../../core/errors/user-error';

/** « Que faire ? » sous un message d'erreur : la prochaine action concrète (rien si le message la donne déjà). */
@Component({
  selector: 'app-error-next-step',
  imports: [MatIconModule],
  template: `
    @if (error().action; as action) {
      <p class="next-step" data-testid="error-next-step">
        <mat-icon aria-hidden="true">arrow_forward</mat-icon>
        <span><strong>Que faire ?</strong> {{ action }}</span>
      </p>
    }
  `,
  styles: `
    :host {
      display: block;
    }
    .next-step {
      display: flex;
      align-items: flex-start;
      gap: 6px;
      margin: 6px 0 0;
      font: var(--mat-sys-body-medium);
    }
    mat-icon {
      flex: none;
      width: 18px;
      height: 18px;
      font-size: 18px;
      margin-top: 2px;
    }
  `,
})
export class ErrorNextStep {
  readonly error = input.required<Pick<UserError, 'action'>>();
}
