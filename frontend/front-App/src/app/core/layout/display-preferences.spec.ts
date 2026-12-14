import { TestBed } from '@angular/core/testing';

import {
  DISPLAY_STORAGE_KEY,
  DisplayPreferencesService,
  parsePreferences,
} from './display-preferences';

describe('DisplayPreferencesService (amélioration 36)', () => {
  const html = document.documentElement;

  beforeEach(() => {
    localStorage.clear();
    html.classList.remove('theme-light', 'theme-dark', 'large-text');
  });

  it('suit le système par défaut, puis applique et mémorise le choix', () => {
    const prefs = TestBed.inject(DisplayPreferencesService);
    TestBed.tick();
    expect(prefs.theme()).toBe('auto');
    expect(html.classList.contains('theme-dark')).toBe(false);

    prefs.setTheme('dark');
    prefs.toggleLargeText();
    TestBed.tick();
    expect(html.classList.contains('theme-dark')).toBe(true);
    expect(html.classList.contains('large-text')).toBe(true);
    expect(parsePreferences(localStorage.getItem(DISPLAY_STORAGE_KEY))).toEqual({
      theme: 'dark',
      largeText: true,
    });

    prefs.setTheme('light');
    TestBed.tick();
    expect(html.classList.contains('theme-dark')).toBe(false);
    expect(html.classList.contains('theme-light')).toBe(true);
  });

  it('ignore une préférence illisible', () => {
    expect(parsePreferences('{oups')).toEqual({ theme: 'auto', largeText: false });
    expect(parsePreferences('{"theme":"rose","largeText":"oui"}')).toEqual({
      theme: 'auto',
      largeText: false,
    });
  });
});
