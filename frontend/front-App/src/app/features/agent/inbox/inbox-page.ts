import { formatDate } from '@angular/common';
import { HttpResourceRef, httpResource } from '@angular/common/http';
import { Component, LOCALE_ID, computed, inject } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { RouterLink } from '@angular/router';

import { Page } from '../../../core/api/api-models';
import { SessionService } from '../../../core/auth/session.service';
import { toUserError } from '../../../core/errors/user-error';
import { Enrollment } from '../../../shared/domain/enrollments';
import { FinancialAlert, Payment, formatXaf } from '../../../shared/domain/payments';

/** Nombre d'éléments montrés par rubrique ; le lien « Tout voir » mène à la liste complète. */
export const INBOX_PREVIEW = 5;

interface InboxItem {
  id: string;
  title: string;
  detail: string;
  link: string;
  /** Marque à côté du titre (« L'étudiant a répondu »). */
  flag?: string;
}

interface InboxSection {
  key: string;
  title: string;
  /** Pourquoi c'est à traiter, en une phrase. */
  why: string;
  icon: string;
  total: number | null;
  items: InboxItem[];
  /** Message d'erreur si la rubrique n'a pas pu être lue (les autres restent affichées). */
  failure: string | null;
  loading: boolean;
  all: { link: string; queryParams?: Record<string, string>; label: string };
}

function section(
  resource: HttpResourceRef<Page<unknown> | undefined>,
  base: Omit<InboxSection, 'total' | 'items' | 'failure' | 'loading'>,
  toItem: (value: never) => InboxItem,
  /** Filtre côté page : le total est alors celui des éléments retenus. */
  keep?: (value: never) => boolean,
): InboxSection {
  const error = resource.error();
  if (error) {
    const failure = toUserError(error);
    return { ...base, total: null, items: [], loading: false, failure: failure.title };
  }
  if (!resource.hasValue() || !resource.value()) {
    return { ...base, total: null, items: [], loading: true, failure: null };
  }
  const page = resource.value()!;
  const values = keep ? (page.content as never[]).filter(keep) : (page.content as never[]);
  return {
    ...base,
    total: keep ? values.length : (page.page.totalElements ?? values.length),
    items: values.slice(0, INBOX_PREVIEW).map(toItem),
    loading: false,
    failure: null,
  };
}

/**
 * Point 17 : « À traiter », tout ce qui attend l'agent, tiré des listes existantes (aucune API
 * nouvelle). Chaque rubrique dit pourquoi elle est là, montre les premiers éléments et mène à la
 * liste complète ; une rubrique en panne n'empêche pas d'afficher les autres.
 */
@Component({
  selector: 'app-inbox-page',
  imports: [RouterLink, MatButtonModule, MatIconModule],
  templateUrl: './inbox-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './inbox-page.scss'],
})
export class InboxPage {
  private readonly role = inject(SessionService).role;
  private readonly locale = inject(LOCALE_ID);
  private readonly date = (iso: string, format: string) => formatDate(iso, format, this.locale);
  private readonly enrollmentStaff = computed(() =>
    ['INSCRIPTION_AGENT', 'ADMIN'].includes(this.role() ?? ''),
  );
  private readonly financeStaff = computed(() =>
    ['FINANCE_AGENT', 'ADMIN'].includes(this.role() ?? ''),
  );

  private enrollments(status: string, size = INBOX_PREVIEW) {
    return httpResource<Page<Enrollment>>(() =>
      this.enrollmentStaff()
        ? { url: '/api/enrollments', params: { status, sort: 'oldest', page: 0, size } }
        : undefined,
    );
  }

  private readonly submitted = this.enrollments('SOUMIS');
  /** Les réponses d'étudiants se repèrent dans les demandes en vérification (champ studentRepliedAt). */
  private readonly inReview = this.enrollments('EN_COURS_VERIFICATION', 50);
  private readonly suspended = this.enrollments('A_VERIFIER');
  private readonly payments = httpResource<Page<Payment>>(() =>
    this.financeStaff()
      ? {
          url: '/api/payments',
          params: { status: 'EN_ATTENTE', page: 0, size: INBOX_PREVIEW },
        }
      : undefined,
  );
  private readonly alerts = httpResource<Page<FinancialAlert>>(() =>
    this.financeStaff()
      ? {
          url: '/api/payments/alerts',
          params: { resolved: false, page: 0, size: INBOX_PREVIEW },
        }
      : undefined,
  );

  private readonly enrollmentItem = (enrollment: Enrollment): InboxItem => ({
    id: enrollment.id,
    title: `${enrollment.matricule} · ${enrollment.formationTitle}`,
    detail: `Soumise le ${this.date(enrollment.createdAt, 'd MMMM y')}`,
    link: `/agent/inscriptions/${enrollment.id}`,
    flag: enrollment.studentRepliedAt ? "L'étudiant a répondu" : undefined,
  });

  protected readonly sections = computed<InboxSection[]>(() => {
    const sections: InboxSection[] = [];
    if (this.enrollmentStaff()) {
      sections.push(
        section(
          this.submitted,
          {
            key: 'submitted',
            title: 'Nouvelles demandes',
            why: 'Soumises par les étudiants, pas encore prises en charge. Les plus anciennes en premier.',
            icon: 'inbox',
            all: {
              link: '/agent/inscriptions',
              queryParams: { statut: 'SOUMIS' },
              label: 'Toutes les nouvelles demandes',
            },
          },
          this.enrollmentItem as (value: never) => InboxItem,
        ),
        section(
          this.inReview,
          {
            key: 'replies',
            title: 'Réponses des étudiants',
            why: "L'étudiant a répondu à votre message : la demande attend votre lecture.",
            icon: 'mark_chat_unread',
            all: {
              link: '/agent/inscriptions',
              queryParams: { statut: 'EN_COURS_VERIFICATION' },
              label: 'Toutes les demandes en vérification',
            },
          },
          this.enrollmentItem as (value: never) => InboxItem,
          ((enrollment: Enrollment) => !!enrollment.studentRepliedAt) as (value: never) => boolean,
        ),
        section(
          this.suspended,
          {
            key: 'suspended',
            title: 'Validations suspendues',
            why: 'Un point est à vérifier avant de pouvoir décider (paiement contesté, par exemple).',
            icon: 'pause_circle',
            all: {
              link: '/agent/inscriptions',
              queryParams: { statut: 'A_VERIFIER' },
              label: 'Toutes les validations suspendues',
            },
          },
          this.enrollmentItem as (value: never) => InboxItem,
        ),
      );
    }
    if (this.financeStaff()) {
      sections.push(
        section(
          this.payments,
          {
            key: 'payments',
            title: 'Paiements à confirmer',
            why: 'Paiements commencés mais pas encore confirmés : confirmez ceux reçus en caisse.',
            icon: 'receipt_long',
            all: { link: '/agent/paiements', label: 'Tous les paiements en attente' },
          },
          ((payment: Payment) => ({
            id: payment.id,
            title: `${payment.paymentRef} · ${formatXaf(payment.amount)}`,
            detail: `Commencé le ${this.date(payment.createdAt, "d MMMM y 'à' HH:mm")}`,
            link: '/agent/paiements',
          })) as (value: never) => InboxItem,
        ),
        section(
          this.alerts,
          {
            key: 'alerts',
            title: 'Alertes financières ouvertes',
            why: 'Situations anormales signalées par le service des paiements (remboursement à étudier…).',
            icon: 'warning',
            all: { link: '/agent/alertes', label: 'Toutes les alertes' },
          },
          ((alert: FinancialAlert) => ({
            id: alert.id,
            title: `${alert.paymentRef} · ${formatXaf(alert.amount)}`,
            detail: alert.message,
            link: '/agent/alertes',
          })) as (value: never) => InboxItem,
        ),
      );
    }
    return sections;
  });

  /** Vrai quand toutes les rubriques sont lues et vides. */
  protected readonly allClear = computed(() =>
    this.sections().every((item) => !item.loading && !item.failure && item.total === 0),
  );

  protected reload(): void {
    for (const resource of [this.submitted, this.inReview, this.suspended]) {
      if (this.enrollmentStaff()) resource.reload();
    }
    if (this.financeStaff()) {
      this.payments.reload();
      this.alerts.reload();
    }
  }
}
