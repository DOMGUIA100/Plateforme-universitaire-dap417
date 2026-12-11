import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';

import type { Schemas } from '../../../core/api/api-models';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';

export type ServicesHealth = Schemas['ServicesHealth'];
export type ServiceHealth = ServicesHealth['services'][number];

/** Actualisation automatique (onglet visible uniquement). */
export const HEALTH_POLL_MS = 30_000;

/** Phrase de synthèse, annoncée aux lecteurs d'écran à chaque actualisation. */
export function healthSummary(services: readonly ServiceHealth[]): string {
  const up = services.filter((service) => service.status === 'UP').length;
  if (up === services.length) {
    return `Les ${services.length} services sont disponibles.`;
  }
  const down = services.length - up;
  return `${down} service${down > 1 ? 's' : ''} sur ${services.length} indisponible${down > 1 ? 's' : ''} ou non vérifié${down > 1 ? 's' : ''}.`;
}

/** Santé des services (administrateur, exigence N6) : état de chaque service vu par la Gateway. */
@Component({
  selector: 'app-health-page',
  imports: [DatePipe, MatButtonModule, MatIconModule, AsyncState, AsyncData, StatusBadge],
  templateUrl: './health-page.html',
  styleUrl: './health-page.scss',
})
export class HealthPage {
  protected readonly health = httpResource<ServicesHealth>(() => '/api/admin/services/health');

  protected readonly summary = computed(() =>
    this.health.hasValue() ? healthSummary(this.health.value()?.services ?? []) : '',
  );
  protected readonly allUp = computed(
    () => this.health.hasValue() && this.health.value()?.services.every((s) => s.status === 'UP'),
  );

  constructor() {
    const timer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        this.health.reload();
      }
    }, HEALTH_POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  protected refresh(): void {
    this.health.reload();
  }
}
