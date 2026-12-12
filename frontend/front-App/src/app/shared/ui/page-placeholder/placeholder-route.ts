import { CanMatchFn, Route } from '@angular/router';

import { PagePlaceholder } from './page-placeholder';

/** Route provisoire : chaque membre remplace `component` par son écran réel. */
export function placeholderRoute(options: {
  path: string;
  title: string;
  owner: string;
  /** Ce que l'utilisateur peut faire en attendant (texte simple, sans jargon). */
  message: string;
  /** Lien utile en attendant l'écran réel. */
  alternative?: { label: string; link: string };
  apis?: readonly string[];
  canMatch?: CanMatchFn[];
}): Route {
  return {
    path: options.path,
    title: options.title,
    canMatch: options.canMatch,
    component: PagePlaceholder,
    data: {
      heading: options.title,
      owner: options.owner,
      message: options.message,
      alternative: options.alternative ?? null,
      apis: options.apis ?? [],
    },
  };
}
