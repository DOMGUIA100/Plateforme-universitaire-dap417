import { Injectable, computed, signal } from '@angular/core';

import { Role, isRole } from './role';

/**
 * Session de l'utilisateur connecté.
 *
 * Interface stable utilisée par le shell, les gardes et l'intercepteur.
 * M1 (lot « Socle et sécurité ») branche ici la vraie connexion (`POST /api/auth/login`)
 * en appelant `start()` : le reste de l'application n'a pas à changer.
 */
export interface Session {
  userId: string;
  email: string;
  displayName: string;
  role: Role;
  accessToken: string;
  /** Instant d'expiration du jeton, en millisecondes depuis l'époque Unix. */
  expiresAt: number;
}

const STORAGE_KEY = 'dap417.session';

@Injectable({ providedIn: 'root' })
export class SessionService {
  private readonly state = signal<Session | null>(restore());

  readonly session = this.state.asReadonly();
  readonly role = computed(() => this.state()?.role ?? null);
  readonly displayName = computed(() => this.state()?.displayName ?? '');

  /** Vrai si une session existe et que son jeton n'a pas expiré. */
  isActive(now: number = Date.now()): boolean {
    const session = this.state();
    return session !== null && session.expiresAt > now;
  }

  hasRole(...roles: Role[]): boolean {
    const role = this.role();
    return role !== null && roles.includes(role);
  }

  start(session: Session): void {
    this.state.set(session);
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(session));
  }

  /** Déconnexion : le jeton est supprimé côté client (cahier §9, limite assumée). */
  end(): void {
    this.state.set(null);
    sessionStorage.removeItem(STORAGE_KEY);
  }
}

function restore(): Session | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) {
      return null;
    }
    const value = JSON.parse(raw) as Partial<Session>;
    if (
      typeof value.userId === 'string' &&
      typeof value.accessToken === 'string' &&
      typeof value.expiresAt === 'number' &&
      isRole(value.role)
    ) {
      return value as Session;
    }
  } catch {
    // Session illisible : on repart d'une session vide.
  }
  sessionStorage.removeItem(STORAGE_KEY);
  return null;
}
