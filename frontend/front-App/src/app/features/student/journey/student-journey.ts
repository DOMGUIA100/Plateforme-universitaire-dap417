import { HttpErrorResponse, httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, effect, inject, untracked } from '@angular/core';
import { MatIconModule } from '@angular/material/icon';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter } from 'rxjs';

import { ApiMutations } from '../../../core/api/api-mutations';
import type { Page } from '../../../core/api/api-models';
import { SessionService } from '../../../core/auth/session.service';
import type { StudentDocument } from '../../../shared/domain/documents';
import type { Enrollment, Payment } from '../dashboard/next-action';
import { ProgressStep, progressSteps } from '../dashboard/progress';

/**
 * « Mon parcours » en tête de chaque page de l'étudiant : où il en est (étape n sur 5) et le lien vers
 * l'étape en cours. Mêmes règles que la liste du tableau de bord (progressSteps), relues à chaque page.
 * Rien n'est affiché tant que les données manquent ou si un service ne répond pas : jamais d'étape fausse.
 */
@Component({
  selector: 'app-student-journey',
  imports: [MatIconModule, RouterLink],
  template: `
    @if (view(); as v) {
      <nav class="journey" aria-label="Mon parcours d'inscription" data-testid="student-journey">
        <ol>
          @for (step of v.steps; track step.label; let i = $index) {
            <li [class]="step.state" [attr.aria-current]="step.state === 'current' ? 'step' : null">
              <a [routerLink]="step.link" [attr.title]="step.label">
                <mat-icon aria-hidden="true">{{ icons[step.state] }}</mat-icon>
                <span class="label">{{ step.label }}</span>
                <span class="visually-hidden">({{ stateLabels[step.state] }})</span>
              </a>
            </li>
          }
        </ol>
        @if (v.current; as current) {
          <p class="next" data-testid="journey-next">
            Étape {{ v.index }} sur {{ v.steps.length }} :
            <a [routerLink]="current.link">{{ current.label }}</a>
            @if (current.detail) {
              <span class="detail">({{ current.detail }})</span>
            }
          </p>
        } @else {
          <p class="next done" data-testid="journey-next">
            <mat-icon aria-hidden="true">celebration</mat-icon>
            Parcours terminé : votre inscription est validée.
            <a routerLink="/etudiant/attestation">Imprimer mon attestation</a>
          </p>
        }
      </nav>
    }
  `,
  styles: `
    .journey {
      margin: 0 0 16px;
      padding: 10px 14px;
      border-radius: 12px;
      background: var(--mat-sys-surface-container-low);
    }
    ol {
      display: flex;
      gap: 4px;
      margin: 0;
      padding: 0;
      list-style: none;
    }
    li {
      flex: 1 1 0;
      min-width: 0;
    }
    li a {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 4px 6px;
      border-radius: 8px;
      color: var(--mat-sys-on-surface-variant);
      text-decoration: none;
      font: var(--mat-sys-label-medium);
    }
    li.done a {
      color: var(--mat-sys-primary);
    }
    li.current a {
      background: var(--mat-sys-primary-container);
      color: var(--mat-sys-on-primary-container);
      font-weight: 600;
    }
    .label {
      overflow: hidden;
      white-space: nowrap;
      text-overflow: ellipsis;
    }
    mat-icon {
      flex: none;
      width: 18px;
      height: 18px;
      font-size: 18px;
    }
    .next {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
      margin: 6px 0 0;
      font: var(--mat-sys-body-medium);
    }
    .detail {
      color: var(--mat-sys-on-surface-variant);
    }
    @media (max-width: 767.98px) {
      li:not(.current) .label {
        display: none;
      }
      li:not(.current) {
        flex: none;
      }
    }
    @media print {
      .journey {
        display: none;
      }
    }
  `,
})
export class StudentJourney {
  private readonly userId = inject(SessionService).session()?.userId;

  protected readonly icons = {
    done: 'check_circle',
    current: 'radio_button_checked',
    todo: 'radio_button_unchecked',
  };
  protected readonly stateLabels = { done: 'terminée', current: 'étape en cours', todo: 'à venir' };

  private readonly profile = httpResource<unknown>(() => '/api/students/me');
  private readonly documents = httpResource<StudentDocument[]>(() =>
    this.userId ? `/api/students/${this.userId}/documents` : undefined,
  );
  private readonly enrollments = httpResource<Page<Enrollment>>(() => ({
    url: '/api/enrollments/my',
    params: { page: 0, size: 1 },
  }));
  private readonly payments = httpResource<Page<Payment>>(() => ({
    url: '/api/payments/my',
    params: { page: 0, size: 20 },
  }));

  protected readonly view = computed<{
    steps: ProgressStep[];
    current: ProgressStep | null;
    index: number;
  } | null>(() => {
    const profileError = this.profile.error();
    const noProfile = profileError instanceof HttpErrorResponse && profileError.status === 404;
    if (profileError && !noProfile) return null;
    const hasProfile = this.profile.hasValue() ? true : noProfile ? false : null;
    const documents = this.documents.hasValue() ? this.documents.value() : noProfile ? [] : null;
    if (this.enrollments.error()) return null;
    const enrollment = this.enrollments.hasValue()
      ? (this.enrollments.value().content[0] ?? null)
      : undefined;
    const payments = this.payments.hasValue() ? this.payments.value().content : null;
    const steps = progressSteps({ hasProfile, documents, enrollment, payments });
    if (!steps) return null;
    const index = steps.findIndex((step) => step.state === 'current');
    return { steps, current: index >= 0 ? steps[index] : null, index: index + 1 };
  });

  constructor() {
    // Une action sur une page (paiement, dépôt, demande) change le parcours : relu à chaque changement de page.
    const subscription = inject(Router)
      .events.pipe(filter((event) => event instanceof NavigationEnd))
      .subscribe(() => this.reload());
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
    // … et après chaque modification réussie sur la page même (dépôt d'une pièce, renvoi du dossier).
    const mutations = inject(ApiMutations);
    const initial = mutations.version();
    effect(() => {
      if (mutations.version() !== initial) {
        untracked(() => this.reload());
      }
    });
  }

  reload(): void {
    this.profile.reload();
    this.documents.reload();
    this.enrollments.reload();
    this.payments.reload();
  }
}
