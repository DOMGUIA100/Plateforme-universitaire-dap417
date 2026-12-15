import { registerLocaleData } from '@angular/common';
import { apiMutationsInterceptor } from './core/api/api-mutations';
import { provideHttpClient, withFetch, withInterceptors } from '@angular/common/http';
import localeFr from '@angular/common/locales/fr';
import {
  ApplicationConfig,
  DEFAULT_CURRENCY_CODE,
  LOCALE_ID,
  inject,
  provideAppInitializer,
  provideBrowserGlobalErrorListeners,
} from '@angular/core';
import { MatIconRegistry } from '@angular/material/icon';
import { TitleStrategy, provideRouter, withComponentInputBinding } from '@angular/router';

import { routes } from './app.routes';
import { authInterceptor } from './core/auth/auth.interceptor';
import { slowRequestsInterceptor } from './core/layout/slow-service';
import { PageTitleStrategy } from './core/layout/page-title.strategy';

registerLocaleData(localeFr);

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideRouter(routes, withComponentInputBinding()),
    provideHttpClient(
      withFetch(),
      withInterceptors([slowRequestsInterceptor, apiMutationsInterceptor, authInterceptor]),
    ),
    { provide: TitleStrategy, useClass: PageTitleStrategy },
    // Dates et nombres à la française ; montants en FCFA (contrat : entiers XAF).
    { provide: LOCALE_ID, useValue: 'fr-FR' },
    { provide: DEFAULT_CURRENCY_CODE, useValue: 'XAF' },
    // Icônes Material Symbols hébergées localement (pas de dépendance à internet en démonstration).
    provideAppInitializer(() => {
      inject(MatIconRegistry).setDefaultFontSetClass('material-symbols-outlined');
    }),
  ],
};
