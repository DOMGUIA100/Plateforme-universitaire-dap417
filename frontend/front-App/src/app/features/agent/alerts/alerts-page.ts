import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';
import { MatPaginatorModule, PageEvent } from '@angular/material/paginator';

import { Page } from '../../../core/api/api-models';
import { FinancialAlert, formatXaf } from '../../../shared/domain/payments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';

/** Libellés des types d'alerte du contrat. */
const ALERT_TYPES: Record<FinancialAlert['type'], { title: string; action: string }> = {
  REJECTED_AFTER_PAYMENT: {
    title: 'Dossier rejeté après paiement',
    action:
      "Remboursement à traiter hors plateforme : contactez l'étudiant avec la référence du paiement.",
  },
};

/**
 * Alertes financières (BF9, scénario 4) : un dossier rejeté alors que ses frais sont payés. Les alertes à
 * traiter d'abord ; l'onglet « Traitées » garde l'historique.
 */
@Component({
  selector: 'app-alerts-page',
  imports: [
    DatePipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    MatPaginatorModule,
    AsyncState,
    AsyncData,
  ],
  templateUrl: './alerts-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './alerts-page.scss'],
})
export class AlertsPage {
  protected readonly types = ALERT_TYPES;
  protected readonly formatXaf = formatXaf;
  protected readonly resolved = signal(false);
  protected readonly pageIndex = signal(0);

  protected readonly alerts = httpResource<Page<FinancialAlert>>(() => ({
    url: '/api/payments/alerts',
    params: { resolved: this.resolved(), page: this.pageIndex(), size: 20 },
  }));

  protected readonly isEmpty = (page: Page<FinancialAlert> | undefined) => !page?.content.length;

  protected onResolved(value: boolean): void {
    this.pageIndex.set(0);
    this.resolved.set(value);
  }

  protected onPage(event: PageEvent): void {
    this.pageIndex.set(event.pageIndex);
  }
}
