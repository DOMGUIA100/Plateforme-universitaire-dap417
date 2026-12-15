import { HttpClient, httpResource } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatSnackBar } from '@angular/material/snack-bar';
import { RouterLink } from '@angular/router';
import { firstValueFrom } from 'rxjs';

import type { Schemas } from '../../../core/api/api-models';
import { toUserError } from '../../../core/errors/user-error';
import { HasUnsavedChanges, warnBeforeUnload } from '../../../core/forms/unsaved-changes';
import { eventLabel } from '../../../core/notifications/notification-events';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';

export type EmailPreferences = Schemas['EmailPreferences'];
type EmailPreference = EmailPreferences['items'][number];

/**
 * Amélioration 23 : « Mes préférences ». Les e-mails essentiels (dossier incomplet, décision, relances,
 * paiement refusé) sont toujours envoyés ; l'étudiant choisit pour les autres. Tout reste visible dans l'application.
 */
@Component({
  selector: 'app-email-preferences-page',
  imports: [
    RouterLink,
    MatButtonModule,
    MatIconModule,
    MatSlideToggleModule,
    AsyncState,
    AsyncData,
  ],
  templateUrl: './email-preferences-page.html',
  styleUrls: ['../../../shared/ui/page.scss', './email-preferences-page.scss'],
})
export class EmailPreferencesPage implements HasUnsavedChanges {
  private readonly http = inject(HttpClient);
  private readonly snackBar = inject(MatSnackBar);

  protected readonly preferences = httpResource<EmailPreferences>(
    () => '/api/notifications/my/preferences',
  );
  protected readonly label = eventLabel;

  /** Choix modifiés et pas encore enregistrés (événement → e-mail voulu). */
  private readonly changes = signal<Partial<Record<EmailPreference['eventType'], boolean>>>({});
  protected readonly saving = signal(false);
  protected readonly error = signal<string | null>(null);

  private readonly items = computed(() =>
    this.preferences.hasValue() ? this.preferences.value().items : [],
  );
  protected readonly mandatory = computed(() => this.items().filter((item) => item.mandatory));
  protected readonly optional = computed(() =>
    this.items()
      .filter((item) => !item.mandatory)
      .map((item) => ({ ...item, email: this.changes()[item.eventType] ?? item.email })),
  );

  toggle(eventType: EmailPreference['eventType'], email: boolean): void {
    this.changes.update((changes) => ({ ...changes, [eventType]: email }));
    this.error.set(null);
  }

  hasUnsavedChanges(): boolean {
    const changes = this.changes();
    return this.items().some(
      (item) =>
        !item.mandatory &&
        changes[item.eventType] !== undefined &&
        changes[item.eventType] !== item.email,
    );
  }

  async save(): Promise<void> {
    if (this.saving()) {
      return;
    }
    this.saving.set(true);
    this.error.set(null);
    try {
      const emailEvents = this.optional()
        .filter((item) => item.email)
        .map((item) => item.eventType);
      const saved = await firstValueFrom(
        this.http.put<EmailPreferences>('/api/notifications/my/preferences', { emailEvents }),
      );
      this.preferences.set(saved);
      this.changes.set({});
      this.snackBar.open('Préférences enregistrées.', 'OK', { duration: 4000 });
    } catch (error) {
      this.error.set(toUserError(error).message);
    } finally {
      this.saving.set(false);
    }
  }

  private readonly unloadWarning = warnBeforeUnload(() => this.hasUnsavedChanges());
}
