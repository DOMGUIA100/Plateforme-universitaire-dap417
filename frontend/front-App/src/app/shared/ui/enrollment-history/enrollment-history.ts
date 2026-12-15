import { DatePipe } from '@angular/common';
import { Component, computed, input } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';

import type { EnrollmentHistory } from '../../domain/enrollments';
import { StatusBadge } from '../status-badge/status-badge';

/**
 * Historique des changements d'état d'une demande (RG5) : du plus récent au plus ancien,
 * avec le commentaire enregistré à chaque étape.
 */
@Component({
  selector: 'app-enrollment-history',
  imports: [DatePipe, StatusBadge, MatIconModule],
  template: `
    <ol class="history" aria-label="Historique de la demande">
      @for (entry of ordered(); track entry.id) {
        <li
          data-testid="history-entry"
          [class.message]="entry.kind === 'MESSAGE'"
          [class.reply]="entry.kind === 'REPLY'"
          [class.payment]="entry.kind === 'PAYMENT'"
        >
          <time [attr.datetime]="entry.createdAt">{{
            entry.createdAt | date: 'd MMM y à HH:mm'
          }}</time>
          @if (entry.kind === 'MESSAGE') {
            <span class="change" data-testid="history-message">
              <mat-icon aria-hidden="true">chat</mat-icon>
              <strong>Message du service des inscriptions</strong>
            </span>
          } @else if (entry.kind === 'REPLY') {
            <span class="change" data-testid="history-reply">
              <mat-icon aria-hidden="true">reply</mat-icon>
              <strong>{{
                audience() === 'student' ? 'Votre réponse' : "Réponse de l'étudiant"
              }}</strong>
            </span>
          } @else if (entry.kind === 'PAYMENT') {
            <span class="change" data-testid="history-payment">
              <mat-icon aria-hidden="true">paid</mat-icon>
              <strong>Frais d'inscription payés</strong>
            </span>
          } @else {
            <span class="change">
              @if (entry.fromStatus) {
                <app-status-badge [status]="entry.fromStatus" />
                <span class="arrow" aria-hidden="true">→</span>
                <span class="visually-hidden">devient</span>
              }
              <app-status-badge [status]="entry.toStatus" />
            </span>
          }
          @if (entry.comment) {
            <p class="comment">{{ entry.comment }}</p>
          }
        </li>
      }
    </ol>
  `,
  styles: `
    .history {
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      display: grid;
      grid-template-columns: 9.5rem 1fr;
      gap: 4px 12px;
      padding: 10px 0;
      border-bottom: 1px solid var(--mat-sys-outline-variant);
    }
    li:last-child {
      border-bottom: none;
    }
    time {
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-medium);
    }
    .change {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 6px;
    }
    li.reply .comment {
      padding: 8px 12px;
      border-left: 3px solid var(--mat-sys-tertiary);
      background: var(--mat-sys-surface-container-low);
      white-space: pre-line;
    }
    li.payment .change mat-icon {
      color: var(--mat-sys-primary);
    }
    li.message .comment {
      padding: 8px 12px;
      border-left: 3px solid var(--mat-sys-primary);
      background: var(--mat-sys-surface-container);
      white-space: pre-line;
    }
    .comment {
      grid-column: 2;
      margin: 0;
      font: var(--mat-sys-body-medium);
    }
    @media (max-width: 767.98px) {
      li {
        grid-template-columns: minmax(0, 1fr);
      }
      .comment {
        grid-column: 1;
      }
    }
  `,
})
export class EnrollmentHistoryList {
  readonly entries = input.required<readonly EnrollmentHistory[]>();
  /** Qui lit l'historique : l'étudiant voit « Votre réponse », l'agent « Réponse de l'étudiant ». */
  readonly audience = input<'student' | 'agent'>('agent');

  protected readonly ordered = computed(() =>
    [...this.entries()].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt)),
  );
}
