import { HttpErrorResponse, HttpHeaders } from '@angular/common/http';

import { Page, Problem } from '../../../core/api/api-models';

/** Données de démonstration au format du contrat (schéma `Document`). */
export interface DemoDocument {
  id: string;
  docType: string;
  originalFilename: string;
  complianceStatus: 'EN_ATTENTE' | 'CONFORME' | 'NON_CONFORME';
  rejectionReason: string | null;
  sizeBytes: number;
}

export type DemoMode = 'data' | 'empty' | 'unavailable' | 'network' | 'slow';

export const DEMO_MODES: { value: DemoMode; label: string }[] = [
  { value: 'data', label: 'Données' },
  { value: 'empty', label: 'Vide' },
  { value: 'slow', label: 'Lenteur' },
  { value: 'unavailable', label: 'Panne 503' },
  { value: 'network', label: 'Réseau coupé' },
];

const TYPES = ['RELEVE_NOTES', 'CNI', 'PHOTO', 'BACCALAUREAT'];
const LABELS: Record<string, string> = {
  RELEVE_NOTES: 'Relevé de notes',
  CNI: "Carte nationale d'identité",
  PHOTO: "Photo d'identité",
  BACCALAUREAT: 'Diplôme du baccalauréat',
};
const STATUSES: DemoDocument['complianceStatus'][] = ['CONFORME', 'NON_CONFORME', 'EN_ATTENTE'];

/** 45 pièces fictives : 3 pages de 20, pour montrer la pagination. */
const ALL_DOCUMENTS: DemoDocument[] = Array.from({ length: 45 }, (_, index) => {
  const status = STATUSES[index % STATUSES.length];
  return {
    id: `doc-${index + 1}`,
    docType: TYPES[index % TYPES.length],
    originalFilename: `piece-${index + 1}.pdf`,
    complianceStatus: status,
    rejectionReason: status === 'NON_CONFORME' ? 'Document illisible' : null,
    sizeBytes: 150_000 + index * 12_345,
  };
});

export function documentLabel(type: string): string {
  return LABELS[type] ?? type;
}

const PAGE_SIZE = 20;

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      reject(signal.reason);
    });
  });
}

/** Simule `GET /api/students/{userId}/documents` (version paginée) selon le mode choisi. */
export async function loadDemoDocuments(
  mode: DemoMode,
  pageIndex: number,
  signal: AbortSignal,
): Promise<Page<DemoDocument>> {
  await delay(mode === 'slow' ? 3000 : 600, signal);

  if (mode === 'unavailable') {
    const problem: Problem = {
      type: 'about:blank',
      title: 'SERVICE_UNAVAILABLE',
      status: 503,
      detail: "Service momentanément indisponible, votre dossier n'a pas été modifié.",
      path: '/api/students/me/documents',
      correlationId: '9f82a1c4-6b1e-4c7a-9d0e-1f2a3b4c5d6e',
      errors: [],
    };
    throw new HttpErrorResponse({ status: 503, error: problem, headers: new HttpHeaders() });
  }
  if (mode === 'network') {
    throw new HttpErrorResponse({ status: 0, error: new ProgressEvent('error') });
  }

  const items = mode === 'empty' ? [] : ALL_DOCUMENTS;
  const start = pageIndex * PAGE_SIZE;
  return {
    content: items.slice(start, start + PAGE_SIZE),
    page: {
      size: PAGE_SIZE,
      number: pageIndex,
      totalElements: items.length,
      totalPages: Math.ceil(items.length / PAGE_SIZE),
    },
  };
}
