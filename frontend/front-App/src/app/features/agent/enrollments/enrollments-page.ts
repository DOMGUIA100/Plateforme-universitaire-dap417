import { DatePipe } from '@angular/common';
import { httpResource } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatSelectModule } from '@angular/material/select';
import { RouterLink } from '@angular/router';

import { EnrollmentStatus, Page } from '../../../core/api/api-models';
import {
  ENROLLMENT_STATUSES,
  ENROLLMENT_TYPE_LABELS,
  Enrollment,
} from '../../../shared/domain/enrollments';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { ResponsiveTable, TableColumn } from '../../../shared/ui/responsive-table/responsive-table';
import { StatusBadge, statusStyle } from '../../../shared/ui/status-badge/status-badge';

/** File des demandes d'inscription (BF7) : filtre par statut, 20 demandes par page, accès à chaque dossier. */
@Component({
  selector: 'app-agent-enrollments-page',
  imports: [
    DatePipe,
    RouterLink,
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
  templateUrl: './enrollments-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './enrollments-page.scss'],
})
export class AgentEnrollmentsPage {
  protected readonly statuses = ENROLLMENT_STATUSES;
  protected readonly typeLabels = ENROLLMENT_TYPE_LABELS;
  protected readonly statusLabel = (status: EnrollmentStatus) => statusStyle(status).label;

  protected readonly status = signal<EnrollmentStatus | null>(null);
  protected readonly pageIndex = signal(0);

  protected readonly enrollments = httpResource<Page<Enrollment>>(() => {
    const params: Record<string, string | number> = { page: this.pageIndex(), size: 20 };
    const status = this.status();
    if (status) {
      params['status'] = status;
    }
    return { url: '/api/enrollments', params };
  });

  protected readonly trackEnrollment = (enrollment: Enrollment) => enrollment.id;

  protected onStatus(status: EnrollmentStatus | null): void {
    this.pageIndex.set(0);
    this.status.set(status);
  }
}
