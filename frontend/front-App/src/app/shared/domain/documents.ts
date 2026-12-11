import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { firstValueFrom } from 'rxjs';

import type { Schemas } from '../../core/api/api-models';

/** Pièces justificatives du dossier étudiant (contrat : Document, DocumentType). */
export type StudentDocument = Schemas['Document'];
export type DocumentType = Schemas['DocumentType'];

/** Les 4 pièces exigées (RG2), dans l'ordre d'affichage. */
export const DOCUMENT_TYPES: readonly DocumentType[] = ['CNI', 'BACCALAUREAT', 'RELEVE_NOTES', 'PHOTO'];

export const DOCUMENT_LABELS: Record<DocumentType, string> = {
  CNI: "Carte nationale d'identité",
  BACCALAUREAT: 'Diplôme du baccalauréat',
  RELEVE_NOTES: 'Relevé de notes',
  PHOTO: "Photo d'identité",
};

/** Mêmes limites que le service Étudiants : PDF, JPEG ou PNG, 5 Mo au plus. */
export const MAX_DOCUMENT_BYTES = 5 * 1024 * 1024;
export const ACCEPTED_MIME_TYPES: readonly string[] = ['application/pdf', 'image/jpeg', 'image/png'];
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

/** Pièce la plus récente de chaque type : c'est elle qui compte pour la complétude du dossier. */
export function latestByType(documents: readonly StudentDocument[]): Map<DocumentType, StudentDocument> {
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
  return [...latestByType(documents).values()].filter((d) => d.complianceStatus === 'CONFORME').length;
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

  async download(document: Pick<StudentDocument, 'id' | 'originalFilename'>): Promise<void> {
    const blob = await firstValueFrom(
      this.http.get(`/api/students/documents/${document.id}/download`, { responseType: 'blob' }),
    );
    const url = URL.createObjectURL(blob);
    try {
      const link = globalThis.document.createElement('a');
      link.href = url;
      link.download = document.originalFilename;
      link.click();
    } finally {
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    }
  }
}
