import { DatePipe } from '@angular/common';
import { HttpClient, HttpErrorResponse, httpResource } from '@angular/common/http';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  effect,
  inject,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatProgressBarModule } from '@angular/material/progress-bar';
import { MatRadioModule } from '@angular/material/radio';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import { Page } from '../../../core/api/api-models';
import { UserError, toUserError } from '../../../core/errors/user-error';
import { Enrollment, Formation, isFinal } from '../../../shared/domain/enrollments';
import {
  CHANNELS,
  CHANNEL_ORDER,
  IdempotencyKeys,
  Payment,
  PaymentChannel,
  formatXaf,
} from '../../../shared/domain/payments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { ErrorReference } from '../../../shared/ui/error-reference/error-reference';
import { ResponsiveTable, TableColumn } from '../../../shared/ui/responsive-table/responsive-table';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { ErrorNextStep } from '../../../shared/ui/error-next-step/error-next-step';

/** Suivi d'un paiement en ligne : un contrôle toutes les 3 s pendant 2 min au plus. */
export const POLL_INTERVAL_MS = 3000;
export const POLL_MAX_ATTEMPTS = 40;

/**
 * Paiement des frais d'inscription (BF8) : choix du moyen, paiement avec clé d'idempotence (un double clic ou
 * un nouvel envoi après une coupure ne crée jamais un second paiement), suivi du paiement en attente jusqu'à
 * la réponse de l'opérateur, nouvel essai après un refus, historique des paiements.
 */
@Component({
  selector: 'app-payments-page',
  imports: [
    ErrorNextStep,
    DatePipe,
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatProgressBarModule,
    MatRadioModule,
    AsyncState,
    AsyncData,
    ErrorReference,
    ResponsiveTable,
    TableColumn,
    StatusBadge,
  ],
  templateUrl: './payments-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './payments-page.scss'],
})
export class PaymentsPage {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);
  private readonly keys = new IdempotencyKeys();
  private readonly alertBox = viewChild<ElementRef<HTMLElement>>('alert');

  protected readonly channels = CHANNELS;
  protected readonly channelOrder = CHANNEL_ORDER;
  protected readonly formatXaf = formatXaf;

  /** Demande la plus récente (le service trie par date décroissante). */
  protected readonly enrollments = httpResource<Page<Enrollment>>(() => ({
    url: '/api/enrollments/my',
    params: { page: 0, size: 1 },
  }));
  protected readonly enrollment = computed(() =>
    this.enrollments.hasValue() ? (this.enrollments.value().content[0] ?? null) : null,
  );
  protected readonly noEnrollment = (page: Page<Enrollment> | undefined) => !page?.content.length;

  /** Frais de la formation demandée (formations ouvertes seulement). */
  protected readonly formations = httpResource<Formation[]>(() => '/api/formations');
  protected readonly fee = computed(() => {
    const enrollment = this.enrollment();
    if (!enrollment || !this.formations.hasValue()) {
      return null;
    }
    return this.formations.value().find((f) => f.id === enrollment.formationId)?.tuitionFee ?? null;
  });

  protected readonly payments = httpResource<Page<Payment>>(() => ({
    url: '/api/payments/my',
    params: { page: 0, size: 20 },
  }));
  protected readonly trackPayment = (payment: Payment) => payment.id;

  /** Paiements de la demande actuelle, avec la dernière version connue du paiement suivi. */
  private readonly forEnrollment = computed(() => {
    const enrollment = this.enrollment();
    if (!enrollment || !this.payments.hasValue()) {
      return [];
    }
    const followed = this.followed();
    return this.payments
      .value()
      .content.filter((p) => p.enrollmentId === enrollment.id)
      .map((p) => (followed && followed.id === p.id ? followed : p));
  });
  protected readonly confirmed = computed(
    () => this.forEnrollment().find((p) => p.status === 'CONFIRME') ?? null,
  );
  protected readonly pending = computed(() => {
    const followed = this.followed();
    if (followed?.status === 'EN_ATTENTE' && followed.enrollmentId === this.enrollment()?.id) {
      return followed;
    }
    return this.forEnrollment().find((p) => p.status === 'EN_ATTENTE') ?? null;
  });
  /** Dernier paiement refusé ou annulé, quand aucun autre n'est en cours ni confirmé. */
  protected readonly lastFailed = computed(() => {
    const latest = this.forEnrollment()[0];
    return latest && (latest.status === 'ECHOUE' || latest.status === 'ANNULE') ? latest : null;
  });

  /** La demande attend encore son paiement : formulaire proposé. */
  protected readonly canPay = computed(() => {
    const enrollment = this.enrollment();
    return (
      !!enrollment &&
      !isFinal(enrollment.status) &&
      this.payments.hasValue() &&
      !this.confirmed() &&
      !this.pending()
    );
  });

  protected readonly channel = signal<PaymentChannel>('MOBILE_MONEY');
  protected readonly paying = signal(false);
  protected readonly failure = signal<UserError | null>(null);

  // ---------- Suivi du paiement en attente ----------

  /** Paiement suivi (version la plus récente reçue du service). */
  protected readonly followed = signal<Payment | null>(null);
  protected readonly polling = signal(false);
  /** Le suivi automatique s'est arrêté sans réponse de l'opérateur. */
  protected readonly pollExhausted = signal(false);
  /** Annonce pour les lecteurs d'écran (zone aria-live). */
  protected readonly announcement = signal('');
  private pollTimer: ReturnType<typeof setTimeout> | undefined;
  private attempts = 0;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.pollTimer));
    // Un paiement en ligne en attente trouvé au chargement est suivi automatiquement.
    effect(() => {
      const pending = this.pending();
      if (pending && CHANNELS[pending.channel].online) {
        untracked(() => this.follow(pending));
      }
    });
  }

  private follow(payment: Payment): void {
    if (this.polling() && this.followed()?.id === payment.id) {
      return;
    }
    clearTimeout(this.pollTimer);
    this.followed.set(payment);
    this.attempts = 0;
    this.pollExhausted.set(false);
    this.polling.set(true);
    this.schedule();
  }

  private schedule(): void {
    this.pollTimer = setTimeout(() => void this.poll(), POLL_INTERVAL_MS);
  }

  private async poll(): Promise<void> {
    const current = this.followed();
    if (!current) {
      return;
    }
    this.attempts++;
    try {
      const fresh = await firstValueFrom(this.http.get<Payment>(`/api/payments/${current.id}`));
      this.followed.set(fresh);
      if (fresh.status !== 'EN_ATTENTE') {
        this.polling.set(false);
        this.settled(fresh);
        return;
      }
    } catch {
      // Coupure passagère : on retente au prochain tour, sans alarmer l'étudiant.
    }
    if (this.attempts >= POLL_MAX_ATTEMPTS) {
      this.polling.set(false);
      this.pollExhausted.set(true);
      return;
    }
    this.schedule();
  }

  private settled(payment: Payment): void {
    const message =
      payment.status === 'CONFIRME'
        ? `Paiement ${payment.paymentRef} confirmé. Votre dossier peut maintenant être validé.`
        : `Paiement ${payment.paymentRef} refusé par l'opérateur. Aucun montant n'a été débité : vous pouvez réessayer.`;
    this.announcement.set(message);
    this.snackBar.open(message, 'OK', { duration: 8000 });
    this.payments.reload();
  }

  /** « Vérifier maintenant » : relance le suivi (après un arrêt ou pour un paiement à la caisse). */
  protected checkNow(): void {
    const pending = this.pending();
    if (!pending) {
      return;
    }
    clearTimeout(this.pollTimer);
    this.followed.set(pending);
    this.attempts = Math.max(0, POLL_MAX_ATTEMPTS - 1);
    this.pollExhausted.set(false);
    this.polling.set(true);
    void this.poll();
  }

  // ---------- Paiement ----------

  async pay(): Promise<void> {
    const enrollment = this.enrollment();
    const amount = this.fee();
    if (!enrollment || amount === null || this.paying()) {
      return;
    }
    this.failure.set(null);
    this.paying.set(true);
    const key = this.keys.current(enrollment.id);
    try {
      const payment = await firstValueFrom(
        this.http.post<Payment>(
          '/api/payments',
          { enrollmentId: enrollment.id, amount, channel: this.channel() },
          { headers: { 'Idempotency-Key': key } },
        ),
      );
      this.keys.clear(enrollment.id);
      const online = CHANNELS[payment.channel].online;
      this.announcement.set(
        online
          ? `Paiement ${payment.paymentRef} envoyé à l'opérateur : en attente de confirmation.`
          : `Paiement ${payment.paymentRef} enregistré : présentez cette référence à la caisse.`,
      );
      this.followed.set(payment);
      if (online && payment.status === 'EN_ATTENTE') {
        this.follow(payment);
      }
      this.payments.reload();
    } catch (error) {
      const failure = toUserError(error);
      // Réponse claire du service (sauf panne ou coupure) : la tentative est terminée, nouvelle clé ensuite.
      if (error instanceof HttpErrorResponse && error.status >= 400 && error.status < 500) {
        this.keys.clear(enrollment.id);
      }
      if (failure.code === 'ALREADY_PAID' || failure.code === 'PAYMENT_IN_PROGRESS') {
        this.payments.reload();
      }
      // La demande a changé entre-temps (validée, rejetée, frais modifiés) : l'écran se remet à jour.
      if (
        failure.code === 'ENROLLMENT_CLOSED' ||
        failure.code === 'ENROLLMENT_NOT_FOUND' ||
        failure.code === 'AMOUNT_MISMATCH'
      ) {
        this.enrollments.reload();
        this.formations.reload();
      }
      this.failure.set(failure);
      setTimeout(() => this.alertBox()?.nativeElement.focus());
    } finally {
      this.paying.set(false);
    }
  }
}
