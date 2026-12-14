import { DestroyRef, inject, signal } from '@angular/core';

/**
 * Amélioration 25 : décompte avant un nouvel essai après un refus 429 (trop de tentatives).
 * À créer dans un contexte d'injection : le minuteur s'arrête avec le composant.
 */
export class Cooldown {
  readonly remaining = signal(0);
  private timer: ReturnType<typeof setInterval> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.stop());
  }

  /** Démarre (ou relance) le décompte ; sans effet pour une durée nulle ou inconnue. */
  start(seconds: number | null): void {
    this.stop();
    if (!seconds || seconds <= 0) {
      return;
    }
    this.remaining.set(Math.ceil(seconds));
    this.timer = setInterval(() => {
      const next = this.remaining() - 1;
      this.remaining.set(Math.max(next, 0));
      if (next <= 0) {
        this.stop();
      }
    }, 1000);
  }

  stop(): void {
    clearInterval(this.timer);
    this.timer = undefined;
    this.remaining.set(0);
  }
}

/** « Réessayez dans 42 s » / « Réessayez dans 1 min 05 ». */
export function waitLabel(seconds: number): string {
  if (seconds < 60) {
    return `Réessayez dans ${seconds} s`;
  }
  const minutes = Math.floor(seconds / 60);
  return `Réessayez dans ${minutes} min ${String(seconds % 60).padStart(2, '0')}`;
}
