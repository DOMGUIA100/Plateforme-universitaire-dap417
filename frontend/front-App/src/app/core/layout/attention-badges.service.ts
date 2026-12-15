import { httpResource } from '@angular/common/http';
import { DestroyRef, Injectable, computed, effect, inject, untracked } from '@angular/core';

import { ApiMutations } from '../api/api-mutations';

import type { Page, Schemas } from '../api/api-models';
import { SessionService } from '../auth/session.service';
import { UnreadCountService } from '../notifications/unread-count.service';

type StudentDocument = Schemas['Document'];
type Enrollment = Schemas['Enrollment'];

/** Point 18 : les compteurs des agents sont relus à cette fréquence (et après chacune de leurs actions). */
export const AGENT_BADGES_REFRESH_MS = 60_000;

const plural = (count: number, word: string) => `${count} ${word}${count > 1 ? 's' : ''}`;

/** Repère affiché à côté d'une entrée du menu (texte court, lu tel quel par les lecteurs d'écran). */
export interface AttentionBadge {
  text: string;
  /** « urgent » : l'utilisateur doit agir ; sinon simple information. */
  urgent: boolean;
}

/**
 * Repères du menu. Étudiant : pièces refusées, dossier à compléter, notifications non lues.
 * Agents (point 18) : demandes à traiter, paiements en attente, alertes ouvertes.
 * Chaque rôle n'interroge que ses propres services. Une erreur fait simplement disparaître le repère.
 */
@Injectable({ providedIn: 'root' })
export class AttentionBadgesService {
  private readonly session = inject(SessionService);
  private readonly unread = inject(UnreadCountService);

  private readonly documents = httpResource<StudentDocument[]>(() => {
    const session = this.session.session();
    return session?.role === 'STUDENT' ? `/api/students/${session.userId}/documents` : undefined;
  });

  private readonly latest = httpResource<Page<Enrollment>>(() =>
    this.session.role() === 'STUDENT'
      ? { url: '/api/enrollments/my', params: { page: 0, size: 1 } }
      : undefined,
  );

  private readonly isEnrollmentStaff = computed(() =>
    ['INSCRIPTION_AGENT', 'ADMIN'].includes(this.session.role() ?? ''),
  );
  private readonly isFinanceStaff = computed(() =>
    ['FINANCE_AGENT', 'ADMIN'].includes(this.session.role() ?? ''),
  );

  private readonly enrollmentStats = httpResource<Schemas['EnrollmentStats']>(() =>
    this.isEnrollmentStaff() ? '/api/enrollments/stats' : undefined,
  );
  private readonly pendingPayments = httpResource<Page<unknown>>(() =>
    this.isFinanceStaff()
      ? { url: '/api/payments', params: { status: 'EN_ATTENTE', page: 0, size: 1 } }
      : undefined,
  );
  private readonly openAlerts = httpResource<Page<unknown>>(() =>
    this.isFinanceStaff()
      ? { url: '/api/payments/alerts', params: { resolved: false, page: 0, size: 1 } }
      : undefined,
  );

  constructor() {
    // Après une action réussie (dépôt, décision, encaissement…), les repères se relisent aussitôt.
    const mutations = inject(ApiMutations);
    let seen = mutations.version();
    effect(() => {
      const version = mutations.version();
      if (version !== seen) {
        seen = version;
        untracked(() => this.refresh());
      }
    });
    const timer = setInterval(() => {
      if (this.isEnrollmentStaff() || this.isFinanceStaff()) {
        this.refresh();
      }
    }, AGENT_BADGES_REFRESH_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  readonly badges = computed<Record<string, AttentionBadge>>(() => {
    const badges: Record<string, AttentionBadge> = {};
    if (this.enrollmentStats.hasValue()) {
      const counts = this.enrollmentStats.value().counts;
      const toHandle = (counts['SOUMIS'] ?? 0) + (counts['A_VERIFIER'] ?? 0);
      if (toHandle > 0) {
        badges['/agent/inscriptions'] = { text: `${toHandle} à traiter`, urgent: true };
      }
    }
    if (this.pendingPayments.hasValue()) {
      const pending = this.pendingPayments.value().page.totalElements ?? 0;
      if (pending > 0) {
        badges['/agent/paiements'] = { text: `${pending} en attente`, urgent: false };
      }
    }
    if (this.openAlerts.hasValue()) {
      const open = this.openAlerts.value().page.totalElements ?? 0;
      if (open > 0) {
        badges['/agent/alertes'] = { text: plural(open, 'ouverte'), urgent: true };
      }
    }
    if (this.documents.hasValue()) {
      const latestByType = new Map<string, StudentDocument>();
      for (const document of this.documents.value()) {
        const known = latestByType.get(document.docType);
        if (!known || known.uploadedAt < document.uploadedAt) {
          latestByType.set(document.docType, document);
        }
      }
      const refused = [...latestByType.values()].filter(
        (document) => document.complianceStatus === 'NON_CONFORME',
      ).length;
      if (refused > 0) {
        badges['/etudiant/pieces'] = {
          text: `${refused} refusée${refused > 1 ? 's' : ''}`,
          urgent: true,
        };
      }
    }
    if (this.latest.hasValue() && this.latest.value().content[0]?.status === 'INCOMPLET') {
      badges['/etudiant/dossier'] = { text: 'À compléter', urgent: true };
    }
    const unread = this.unread.count();
    if (unread > 0) {
      badges['/etudiant/notifications'] = {
        text: `${unread} non lue${unread > 1 ? 's' : ''}`,
        urgent: false,
      };
    }
    return badges;
  });

  refresh(): void {
    if (this.session.role() === 'STUDENT') {
      this.documents.reload();
      this.latest.reload();
    }
    if (this.isEnrollmentStaff()) {
      this.enrollmentStats.reload();
    }
    if (this.isFinanceStaff()) {
      this.pendingPayments.reload();
      this.openAlerts.reload();
    }
  }
}
