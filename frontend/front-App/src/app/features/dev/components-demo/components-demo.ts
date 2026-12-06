import { DecimalPipe } from '@angular/common';
import { Component, resource, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatIconModule } from '@angular/material/icon';

import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import {
  EnrollmentStatus,
  EnrollmentTimeline,
} from '../../../shared/ui/enrollment-timeline/enrollment-timeline';
import { ResponsiveTable, TableColumn } from '../../../shared/ui/responsive-table/responsive-table';
import { StatusBadge } from '../../../shared/ui/status-badge/status-badge';
import { DEMO_MODES, DemoDocument, DemoMode, documentLabel, loadDemoDocuments } from './demo-data';

/**
 * Catalogue des composants partagés (développement uniquement) :
 * montre chaque composant et chacun des 4 états, sans backend.
 */
@Component({
  selector: 'app-components-demo',
  imports: [
    DecimalPipe,
    MatButtonModule,
    MatButtonToggleModule,
    MatIconModule,
    AsyncState,
    AsyncData,
    ResponsiveTable,
    TableColumn,
    StatusBadge,
    EnrollmentTimeline,
  ],
  templateUrl: './components-demo.html',
  styleUrl: './components-demo.scss',
})
export class ComponentsDemo {
  protected readonly modes = DEMO_MODES;
  protected readonly mode = signal<DemoMode>('data');
  protected readonly pageIndex = signal(0);

  protected readonly documents = resource({
    params: () => ({ mode: this.mode(), page: this.pageIndex() }),
    loader: ({ params, abortSignal }) => loadDemoDocuments(params.mode, params.page, abortSignal),
  });

  protected readonly badgeGroups: { title: string; statuses: string[]; domain?: string }[] = [
    {
      title: "Demande d'inscription",
      statuses: ['SOUMIS', 'EN_COURS_VERIFICATION', 'INCOMPLET', 'A_VERIFIER', 'VALIDE', 'REJETE'],
    },
    { title: 'Paiement', statuses: ['EN_ATTENTE', 'CONFIRME', 'ECHOUE', 'ANNULE'] },
    { title: 'Pièce justificative', statuses: ['EN_ATTENTE', 'CONFORME', 'NON_CONFORME'] },
    { title: 'Résultat', statuses: ['BROUILLON', 'VALIDE'], domain: 'result' },
    { title: 'Santé des services', statuses: ['UP', 'DOWN', 'UNKNOWN'] },
  ];

  protected readonly timelineStatuses: EnrollmentStatus[] = [
    'SOUMIS',
    'INCOMPLET',
    'EN_COURS_VERIFICATION',
    'A_VERIFIER',
    'VALIDE',
    'REJETE',
  ];
  protected readonly timelineStatus = signal<EnrollmentStatus>('EN_COURS_VERIFICATION');

  protected readonly label = documentLabel;
  protected readonly trackDocument = (row: DemoDocument) => row.id;

  protected setMode(mode: DemoMode): void {
    this.pageIndex.set(0);
    this.mode.set(mode);
  }
}
