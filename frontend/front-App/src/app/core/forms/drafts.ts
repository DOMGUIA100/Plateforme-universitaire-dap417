import { Injectable, signal } from '@angular/core';

const PREFIX = 'dap417.draft.';
/** Un brouillon plus ancien n'est plus proposé (la saisie n'a sans doute plus de sens). */
export const DRAFT_MAX_AGE_MS = 24 * 60 * 60 * 1000;

interface StoredDraft {
  value: unknown;
  savedAt: number;
}

/**
 * Point 3 : saisie conservée quand la session expire. Au moment de la sortie forcée vers la
 * connexion, chaque formulaire inscrit enregistre sa saisie (sessionStorage de l'onglet, propre au
 * compte) ; après reconnexion, la page la remet en place et le dit. La sortie forcée ne demande pas
 * « Quitter sans enregistrer ? » : la saisie n'est pas perdue.
 */
@Injectable({ providedIn: 'root' })
export class FormDrafts {
  private readonly savers = new Set<() => void>();
  private readonly forced = signal(false);
  /** Vrai pendant la sortie forcée : le garde des modifications laisse partir sans confirmation. */
  readonly leavingForExpiry = this.forced.asReadonly();

  register(saver: () => void): () => void {
    this.savers.add(saver);
    return () => this.savers.delete(saver);
  }

  /** Enregistre toutes les saisies en cours ; à appeler avant de terminer la session. */
  saveAllForExpiry(): void {
    this.forced.set(true);
    for (const saver of this.savers) {
      try {
        saver();
      } catch {
        // Un formulaire en échec n'empêche pas d'enregistrer les autres.
      }
    }
  }

  /** Fin de la sortie forcée (navigation vers la connexion terminée). */
  expiryHandled(): void {
    this.forced.set(false);
  }

  store(key: string, value: unknown): void {
    try {
      sessionStorage.setItem(PREFIX + key, JSON.stringify({ value, savedAt: Date.now() }));
    } catch {
      // Stockage plein ou interdit : la saisie ne peut pas être conservée, rien ne casse.
    }
  }

  /** Rend le brouillon et l'efface (il n'est proposé qu'une fois). */
  take<T>(key: string): T | null {
    try {
      const raw = sessionStorage.getItem(PREFIX + key);
      if (raw === null) return null;
      sessionStorage.removeItem(PREFIX + key);
      const draft = JSON.parse(raw) as StoredDraft;
      return Date.now() - draft.savedAt <= DRAFT_MAX_AGE_MS ? (draft.value as T) : null;
    } catch {
      return null;
    }
  }
}
