import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';

import { ConnectionStatus } from './core/layout/connection-status';
import { DisplayPreferencesService } from './core/layout/display-preferences';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ConnectionStatus],
  template: '<app-connection-status /><router-outlet />',
})
export class App {
  // Amélioration 36 : préférences d'affichage appliquées dès le démarrage, pages publiques comprises.
  constructor() {
    inject(DisplayPreferencesService);
  }
}
