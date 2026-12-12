import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable } from 'rxjs';

import { Schemas } from '../api/api-models';
import { Session } from './session.service';

export type AuthResponse = Schemas['AuthResponse'];
export type LoginRequest = Schemas['LoginRequest'];
export type RegisterRequest = Schemas['RegisterRequest'];

/** Appels du service Authentification (M1), à travers la Gateway. */
@Injectable({ providedIn: 'root' })
export class AuthApi {
  private readonly http = inject(HttpClient);

  login(body: LoginRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/login', body);
  }

  /** 201 : le compte étudiant est créé ET l'utilisateur est connecté (jeton dans la réponse). */
  register(body: RegisterRequest): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/register', body);
  }

  /** Nouveau jeton à partir du jeton en cours, encore valide (« Rester connecté »). */
  refresh(): Observable<AuthResponse> {
    return this.http.post<AuthResponse>('/api/auth/refresh', null);
  }
}

/**
 * Construit la session à partir de la réponse de connexion.
 * - L'expiration est calculée avec `expiresIn` et l'horloge du navigateur, pas avec le claim `exp` :
 *   une horloge de poste mal réglée ne fait donc pas expirer la session trop tôt ou trop tard.
 * - Le nom affiché vient du claim `name` ; à défaut, l'adresse e-mail.
 * Le jeton n'est pas vérifié ici : c'est le rôle de la Gateway et des services.
 */
export function sessionFromAuthResponse(response: AuthResponse, now: number = Date.now()): Session {
  const claims = decodeJwtPayload(response.accessToken);
  const email = typeof claims['email'] === 'string' ? claims['email'] : '';
  const name = typeof claims['name'] === 'string' && claims['name'].trim() ? claims['name'].trim() : email;
  return {
    userId: response.userId,
    email,
    displayName: name,
    role: response.role,
    accessToken: response.accessToken,
    expiresAt: now + response.expiresIn * 1000,
  };
}

/** Partie centrale d'un JWT, décodée en UTF-8 (noms accentués). Objet vide si illisible. */
export function decodeJwtPayload(token: string): Record<string, unknown> {
  return decodeJwtPart(token, 1);
}

/** Algorithme de signature annoncé dans l'en-tête du jeton (`RS256` pour le service Authentification). */
export function jwtAlgorithm(token: string): string | null {
  const alg = decodeJwtPart(token, 0)['alg'];
  return typeof alg === 'string' ? alg : null;
}

function decodeJwtPart(token: string, index: number): Record<string, unknown> {
  const part = token.split('.')[index];
  if (!part) {
    return {};
  }
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(part.length / 4) * 4, '=');
    const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes));
    return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}
