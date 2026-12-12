import { httpResource } from '@angular/common/http';
import { Injectable, computed, inject } from '@angular/core';

import type { Page, Schemas } from '../api/api-models';
import { SessionService } from '../auth/session.service';
import { UnreadCountService } from '../notifications/unread-count.service';

type StudentDocument = Schemas['Document'];
type Enrollment = Schemas['Enrollment'];

/** Repère affiché à côté d'une entrée du menu (texte court, lu tel quel par les lecteurs d'écran). */
export interface AttentionBadge {
  text: string;
  /** « urgent » : l'utilisateur doit agir ; sinon simple information. */
  urgent: boolean;
}

/**
 * Repères du menu de l'étudiant : pièces refusées, dossier à compléter, notifications non lues.
 * Aucune requête pour les autres rôles. Une erreur fait simplement disparaître le repère.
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

  readonly badges = computed<Record<string, AttentionBadge>>(() => {
    const badges: Record<string, AttentionBadge> = {};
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
        badges['/etudiant/pieces'] = { text: `${refused} refusée${refused > 1 ? 's' : ''}`, urgent: true };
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
  }
}
