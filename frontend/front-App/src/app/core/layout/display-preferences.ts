import { DOCUMENT } from '@angular/common';
import { Injectable, effect, inject, signal } from '@angular/core';

export type ThemeChoice = 'auto' | 'light' | 'dark';

export interface DisplayPreferences {
  theme: ThemeChoice;
  largeText: boolean;
}

export const DISPLAY_STORAGE_KEY = 'dap417.display';
const DEFAULTS: DisplayPreferences = { theme: 'auto', largeText: false };

/** Lit les préférences enregistrées ; toute valeur inattendue revient aux valeurs par défaut. */
export function parsePreferences(raw: string | null): DisplayPreferences {
  try {
    const value = JSON.parse(raw ?? '{}') as Partial<DisplayPreferences>;
    return {
      theme: value.theme === 'light' || value.theme === 'dark' ? value.theme : 'auto',
      largeText: value.largeText === true,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

/**
 * Amélioration 36 : thème clair ou sombre (par défaut celui du système) et texte agrandi.
 * Appliqué sur <html> (classes `theme-light`, `theme-dark`, `large-text`), mémorisé sur cet appareil.
 */
@Injectable({ providedIn: 'root' })
export class DisplayPreferencesService {
  private readonly root = inject(DOCUMENT).documentElement;
  private readonly state = signal<DisplayPreferences>(parsePreferences(this.read()));

  readonly theme = () => this.state().theme;
  readonly largeText = () => this.state().largeText;

  constructor() {
    effect(() => {
      const { theme, largeText } = this.state();
      this.root.classList.toggle('theme-light', theme === 'light');
      this.root.classList.toggle('theme-dark', theme === 'dark');
      this.root.classList.toggle('large-text', largeText);
      this.write(JSON.stringify(this.state()));
    });
  }

  setTheme(theme: ThemeChoice): void {
    this.state.update((current) => ({ ...current, theme }));
  }

  toggleLargeText(): void {
    this.state.update((current) => ({ ...current, largeText: !current.largeText }));
  }

  private read(): string | null {
    try {
      return localStorage.getItem(DISPLAY_STORAGE_KEY);
    } catch {
      return null;
    }
  }

  private write(value: string): void {
    try {
      localStorage.setItem(DISPLAY_STORAGE_KEY, value);
    } catch {
      // Navigation privée : la préférence vaut pour la session seulement.
    }
  }
}
