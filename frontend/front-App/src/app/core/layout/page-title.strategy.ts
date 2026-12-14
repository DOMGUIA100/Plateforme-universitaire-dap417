import { Injectable, effect, inject, signal } from '@angular/core';
import { Title } from '@angular/platform-browser';
import { RouterStateSnapshot, TitleStrategy } from '@angular/router';

import { UnreadCountService } from '../notifications/unread-count.service';

export const APP_NAME = 'Plateforme universitaire';

/** « (2) Page · Plateforme universitaire » : le nombre de non lues reste visible depuis un autre onglet. */
export function tabTitle(page: string | undefined, unread: number): string {
  const base = page ? `${page} · ${APP_NAME}` : APP_NAME;
  return unread > 0 ? `(${unread > 99 ? '99+' : unread}) ${base}` : base;
}

/**
 * Titre d'onglet « Page · Plateforme universitaire », lu par les lecteurs d'écran à chaque navigation.
 * Amélioration 27 : préfixé du nombre de notifications non lues de l'étudiant.
 */
@Injectable()
export class PageTitleStrategy extends TitleStrategy {
  private readonly title = inject(Title);
  private readonly unread = inject(UnreadCountService);
  private readonly page = signal<string | undefined>(undefined);

  constructor() {
    super();
    effect(() => this.title.setTitle(tabTitle(this.page(), this.unread.count())));
  }

  override updateTitle(snapshot: RouterStateSnapshot): void {
    this.page.set(this.buildTitle(snapshot));
    // Mise à jour immédiate : l'effet suivra au prochain changement du compteur.
    this.title.setTitle(tabTitle(this.page(), this.unread.count()));
  }
}
