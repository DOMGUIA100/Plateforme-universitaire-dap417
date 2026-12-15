import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { ActivatedRoute, RouterLink } from '@angular/router';

import { EnrollmentStatus, Page, Schemas } from '../../../core/api/api-models';
import {
  ENROLLMENT_STATUSES,
  ENROLLMENT_TYPE_LABELS,
  Enrollment,
  isFinal,
  reviewerLabel,
} from '../../../shared/domain/enrollments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { ResponsiveTable, TableColumn } from '../../../shared/ui/responsive-table/responsive-table';
import { StatusBadge, statusStyle } from '../../../shared/ui/status-badge/status-badge';
import { SessionService } from '../../../core/auth/session.service';

/** Statuts « à traiter » mis en avant par les compteurs, avec un libellé orienté action. */
const QUEUE_COUNTERS: readonly { status: EnrollmentStatus; label: string }[] = [
  { status: 'SOUMIS', label: 'à prendre en charge' },
  { status: 'EN_COURS_VERIFICATION', label: 'en vérification' },
  { status: 'A_VERIFIER', label: 'paiement à confirmer' },
  { status: 'INCOMPLET', label: "en attente de l'étudiant" },
];

/** Au-delà, une demande non décidée est signalée comme ancienne (délai annoncé aux étudiants). */
export const OLD_AFTER_DAYS = 3;

const DAY_MS = 24 * 3600 * 1000;

/** Statut demandé dans l'adresse, s'il est connu ; sinon pas de filtre. */
function initialStatus(value: string | null): EnrollmentStatus | null {
  return value && (ENROLLMENT_STATUSES as readonly string[]).includes(value)
    ? (value as EnrollmentStatus)
    : null;
}

/**
 * File des demandes d'inscription (BF7) : compteurs par statut, recherche (matricule, formation),
 * filtre, tri (plus anciennes d'abord par défaut), ancienneté, 20 demandes par page.
 */
@Component({
  selector: 'app-agent-enrollments-page',
  imports: [
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    AsyncState,
    AsyncData,
    ResponsiveTable,
    TableColumn,
    StatusBadge,
  ],
  templateUrl: './enrollments-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './enrollments-page.scss'],
})
export class AgentEnrollmentsPage {
  private readonly sessionService = inject(SessionService);
  /** « Pris par … » : nom court de l'agent qui vérifie la demande, ou « vous ». */
  protected reviewer(item: Enrollment): string {
    return reviewerLabel(item, this.sessionService.session()?.userId);
  }

  protected readonly statuses = ENROLLMENT_STATUSES;
  protected readonly typeLabels = ENROLLMENT_TYPE_LABELS;
  protected readonly statusLabel = (status: EnrollmentStatus) => statusStyle(status).label;

  protected readonly counters = QUEUE_COUNTERS;

  /** `?statut=SOUMIS` (lien de « À traiter ») préfiltre la file. */
  protected readonly status = signal<EnrollmentStatus | null>(
    initialStatus(inject(ActivatedRoute).snapshot.queryParamMap.get('statut')),
  );
  protected readonly pageIndex = signal(0);
  /** Recherche appliquée (après une courte pause de frappe). */
  protected readonly query = signal('');
  protected readonly sort = signal<'oldest' | 'newest'>('oldest');

  protected readonly enrollments = httpResource<Page<Enrollment>>(() => {
    const params: Record<string, string | number> = {
      page: this.pageIndex(),
      size: 20,
      sort: this.sort(),
    };
    const status = this.status();
    if (status) {
      params['status'] = status;
    }
    const query = this.query().trim();
    if (query) {
      params['q'] = query;
    }
    return { url: '/api/enrollments', params };
  });

  protected readonly stats = httpResource<Schemas['EnrollmentStats']>(
    () => '/api/enrollments/stats',
  );
  protected readonly counts = computed(() =>
    this.stats.hasValue() ? this.stats.value().counts : null,
  );

  protected readonly trackEnrollment = (enrollment: Enrollment) => enrollment.id;

  /** Compteur d'un statut (0 si le service ne le renvoie pas). */
  protected countOf(status: EnrollmentStatus): number {
    return this.counts()?.[status] ?? 0;
  }

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  protected onStatus(status: EnrollmentStatus | null): void {
    this.pageIndex.set(0);
    this.status.set(status);
  }

  /** Compteur cliqué : filtre sur ce statut, ou retire le filtre s'il était déjà actif. */
  protected toggleStatus(status: EnrollmentStatus): void {
    this.onStatus(this.status() === status ? null : status);
  }

  protected onSearch(value: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.pageIndex.set(0);
      this.query.set(value);
    }, 300);
  }

  /** État vide après un filtre : afficher de nouveau toutes les demandes. */
  protected clearFilters(input: HTMLInputElement): void {
    clearTimeout(this.searchTimer);
    input.value = '';
    this.pageIndex.set(0);
    this.query.set('');
    this.status.set(null);
  }

  protected onSort(sort: 'oldest' | 'newest'): void {
    this.pageIndex.set(0);
    this.sort.set(sort);
  }

  protected refresh(): void {
    this.enrollments.reload();
    this.stats.reload();
  }

  /** Jours écoulés depuis la dernière soumission (ou nouvelle soumission). */
  protected ageDays(item: Enrollment, now = Date.now()): number {
    const since = new Date(item.resubmittedAt ?? item.createdAt).getTime();
    return Math.max(0, Math.floor((now - since) / DAY_MS));
  }

  protected ageText(item: Enrollment): string {
    const days = this.ageDays(item);
    return days === 0 ? "aujourd'hui" : days === 1 ? 'depuis 1 jour' : `depuis ${days} jours`;
  }

  /** Demande non décidée qui attend depuis plus longtemps que le délai annoncé. */
  protected isOld(item: Enrollment): boolean {
    return (
      !isFinal(item.status) && item.status !== 'INCOMPLET' && this.ageDays(item) >= OLD_AFTER_DAYS
    );
  }
}
