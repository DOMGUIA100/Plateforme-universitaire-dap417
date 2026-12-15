import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';

import { Page } from '../../../core/api/api-models';
import { toUserError } from '../../../core/errors/user-error';
import {
  CHANNELS,
  PAYMENT_STATUSES,
  Payment,
  PaymentStatus,
  formatXaf,
} from '../../../shared/domain/payments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { ResponsiveTable, TableColumn } from '../../../shared/ui/responsive-table/responsive-table';
import { StatusBadge, statusStyle } from '../../../shared/ui/status-badge/status-badge';
import { OfflineConfirmDialog, OfflineConfirmResult } from './offline-confirm-dialog';

/**
 * Paiements (BF9) pour l'agent financier : tous les paiements, plus récents d'abord, filtre par statut
 * (« En attente » par défaut : ce qui demande une action), confirmation d'un paiement reçu à la caisse ou
 * par virement, tracée à son nom (RG5).
 */
@Component({
  selector: 'app-agent-payments-page',
  imports: [
    DatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatSelectModule,
    AsyncState,
    AsyncData,
    ResponsiveTable,
    TableColumn,
    StatusBadge,
  ],
  templateUrl: './agent-payments-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './agent-payments-page.scss'],
})
export class AgentPaymentsPage {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly statuses = PAYMENT_STATUSES;
  protected readonly statusLabel = (status: PaymentStatus) => statusStyle(status).label;
  protected readonly channels = CHANNELS;
  protected readonly formatXaf = formatXaf;

  protected readonly status = signal<PaymentStatus | null>('EN_ATTENTE');
  protected readonly pageIndex = signal(0);
  /** Paiement en cours de confirmation (bouton désactivé). */
  protected readonly confirming = signal<string | null>(null);

  protected readonly payments = httpResource<Page<Payment>>(() => {
    const params: Record<string, string | number> = { page: this.pageIndex(), size: 20 };
    const status = this.status();
    if (status) {
      params['status'] = status;
    }
    return { url: '/api/payments', params };
  });

  protected readonly trackPayment = (payment: Payment) => payment.id;

  protected onStatus(status: PaymentStatus | null): void {
    this.pageIndex.set(0);
    this.status.set(status);
  }

  async confirm(payment: Payment): Promise<void> {
    if (this.confirming()) {
      return;
    }
    const result = await firstValueFrom(
      this.dialog
        .open<OfflineConfirmDialog, Payment, OfflineConfirmResult>(OfflineConfirmDialog, {
          data: payment,
          width: '520px',
          maxWidth: '95vw',
        })
        .afterClosed(),
    );
    if (!result) {
      return;
    }
    this.confirming.set(payment.id);
    try {
      const body = result.comment ? { comment: result.comment } : {};
      const confirmed = await firstValueFrom(
        this.http.patch<Payment>(`/api/payments/${payment.id}/offline-confirmation`, body),
      );
      this.snackBar.open(
        `Paiement ${confirmed.paymentRef} confirmé : l'étudiant est prévenu.`,
        'OK',
        { duration: 6000 },
      );
    } catch (error) {
      const failure = toUserError(error);
      this.snackBar.open(`${failure.title} : ${failure.message}`, 'Fermer', { duration: 8000 });
    } finally {
      this.confirming.set(null);
      this.payments.reload();
    }
  }
}
