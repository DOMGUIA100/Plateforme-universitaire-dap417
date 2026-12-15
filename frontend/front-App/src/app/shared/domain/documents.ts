import { HttpClient, HttpEventType } from '@angular/common/http';
import { Injectable, inject, signal } from '@angular/core';
import { Subscription, firstValueFrom } from 'rxjs';

import type { Schemas } from '../../core/api/api-models';
import { toUserError } from '../../core/errors/user-error';

/** Pièces justificatives du dossier étudiant (contrat : Document, DocumentType). */
export type StudentDocument = Schemas['Document'];
export type DocumentType = Schemas['DocumentType'];

/** Les 4 pièces exigées (RG2), dans l'ordre d'affichage. */
export const DOCUMENT_TYPES: readonly DocumentType[] = [
  'CNI',
  'BACCALAUREAT',
  'RELEVE_NOTES',
  'PHOTO',
];

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  CNI: "Carte nationale d'identité",
  BACCALAUREAT: 'Diplôme du baccalauréat',
  RELEVE_NOTES: 'Relevé de notes',
  PHOTO: "Photo d'identité",
};

/** Mêmes limites que le service Étudiants : PDF, JPEG ou PNG, 5 Mo au plus. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_MIME_TYPES: readonly string[] = [
  'application/pdf',
  'image/jpeg',
  'image/png',
];
export const ACCEPT_ATTRIBUTE = '.pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png';

/** Vérifie un fichier avant l'envoi. Renvoie le message à afficher, ou `null` s'il est acceptable. */
export function checkDocumentFile(file: File): string | null {
  if (file.size === 0) {
    return 'Le fichier est vide.';
  }
  if (!ACCEPTED_MIME_TYPES.includes(file.type)) {
    return 'Seuls les fichiers PDF, JPEG et PNG sont acceptés.';
  }
  if (file.size > MAX_DOCUMENT_BYTES) {
    return `Le fichier fait ${formatSize(file.size)} : la taille maximale est de 5 Mo.`;
  }
  return null;
}

/** Conseils affichés à l'étudiant avant un nouveau dépôt, pour que la pièce soit acceptée. */
export const UPLOAD_TIPS: readonly string[] = [
  'Lisez bien le motif du refus et corrigez exactement ce qui est demandé.',
  'Envoyez le document entier, à plat, net et bien éclairé : tous les textes doivent être lisibles.',
  'Vérifiez que le document est à votre nom, en cours de validité et que c’est bien la pièce demandée.',
  'Format PDF, JPEG ou PNG, 5 Mo au plus.',
];

/** Résultat d'un envoi interrompu par l'étudiant : ni erreur, ni pièce déposée. */
export const UPLOAD_CANCELLED = 'UPLOAD_CANCELLED';

/**
 * Dépôt d'une pièce (multipart `docType` + `file`), partagé par « Mes pièces » et « Mon dossier ».
 * Le fichier est d'abord vérifié dans le navigateur (type, taille). Renvoie le message à afficher,
 * `null` si la pièce est déposée, ou {@link UPLOAD_CANCELLED}.
 * Amélioration 29 : avancement réel (`progress`, en %) et annulation (`cancel`).
 */
@Injectable({ providedIn: 'root' })
export class DocumentUploader {
  private readonly http = inject(HttpClient);
  /** Pourcentage envoyé pendant un dépôt, `null` sinon. */
  readonly progress = signal<number | null>(null);
  private current: { subscription: Subscription; finish: (result: string | null) => void } | null =
    null;

  upload(type: DocumentType, file: File): Promise<string | null> {
    const problem = checkDocumentFile(file);
    if (problem) {
      return Promise.resolve(problem);
    }
    const body = new FormData();
    body.append('docType', type);
    body.append('file', file, file.name);
    this.progress.set(0);
    return new Promise<string | null>((resolve) => {
      const finish = (result: string | null) => {
        this.current = null;
        this.progress.set(null);
        resolve(result);
      };
      const subscription = this.http
        .post<StudentDocument>('/api/students/me/documents', body, {
          reportProgress: true,
          observe: 'events',
        })
        .subscribe({
          next: (event) => {
            if (event.type === HttpEventType.UploadProgress) {
              const total = event.total ?? file.size;
              // 99 % au plus tant que le service n'a pas répondu : l'enregistrement prend encore un instant.
              this.progress.set(
                Math.min(99, Math.round((100 * event.loaded) / Math.max(total, 1))),
              );
            } else if (event.type === HttpEventType.Response) {
              finish(null);
            }
          },
          error: (error: unknown) => finish(toUserError(error).message),
        });
      this.current = { subscription, finish };
    });
  }

  /** Interrompt l'envoi en cours : la pièce précédente, s'il y en a une, reste en place. */
  cancel(): void {
    const current = this.current;
    if (current) {
      current.subscription.unsubscribe();
      current.finish(UPLOAD_CANCELLED);
    }
  }
}

/** Pièce la plus récente de chaque type : c'est elle qui compte pour la complétude du dossier. */
export function latestByType(
  documents: readonly StudentDocument[],
): Map<DocumentType, StudentDocument> {
  const latest = new Map<DocumentType, StudentDocument>();
  for (const document of documents) {
    const current = latest.get(document.docType);
    if (!current || Date.parse(document.uploadedAt) > Date.parse(current.uploadedAt)) {
      latest.set(document.docType, document);
    }
  }
  return latest;
}

/** Nombre de pièces conformes parmi les 4 exigées. */
export function compliantCount(documents: readonly StudentDocument[]): number {
  return [...latestByType(documents).values()].filter((d) => d.complianceStatus === 'CONFORME')
    .length;
}

/** Taille lisible : « 240 Ko », « 1,5 Mo ». */
export function formatSize(bytes: number): string {
  if (bytes < 1024 * 1024) {
    return `${Math.max(1, Math.round(bytes / 1024))} Ko`;
  }
  return `${(bytes / (1024 * 1024)).toLocaleString('fr-FR', { maximumFractionDigits: 1 })} Mo`;
}

/**
 * Téléchargement d'une pièce : la route exige le jeton, un simple lien ne suffit donc pas.
 * Le fichier est récupéré par HttpClient (intercepteur d'authentification), puis enregistré sous son nom d'origine.
 */
@Injectable({ providedIn: 'root' })
export class DocumentDownloader {
  private readonly http = inject(HttpClient);

  /** Contenu de la pièce (aperçu ou téléchargement). */
  fetch(document: Pick<StudentDocument, 'id'>): Promise<Blob> {
    return firstValueFrom(
      this.http.get(`/api/students/documents/${document.id}/download`, { responseType: 'blob' }),
    );
  }

  /** Point 13 : pièces en cours de téléchargement ; leur bouton est désactivé et le dit. */
  private readonly pending = signal<ReadonlySet<string>>(new Set());

  isDownloading(id: string): boolean {
    return this.pending().has(id);
  }

  /** Enregistre la pièce ; un second clic pendant le téléchargement est ignoré. */
  async download(document: Pick<StudentDocument, 'id' | 'originalFilename'>): Promise<void> {
    if (this.pending().has(document.id)) {
      return;
    }
    this.pending.update((ids) => new Set(ids).add(document.id));
    try {
      const blob = await this.fetch(document);
      const url = URL.createObjectURL(blob);
      try {
        const link = globalThis.document.createElement('a');
        link.href = url;
        link.download = document.originalFilename;
        link.click();
      } finally {
        setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } finally {
      this.pending.update((ids) => {
        const next = new Set(ids);
        next.delete(document.id);
        return next;
      });
    }
  }
}
