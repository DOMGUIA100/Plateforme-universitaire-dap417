import { Component, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MAT_DIALOG_DATA, MatDialogModule } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatSelectModule } from '@angular/material/select';

import type { Schemas } from '../../../core/api/api-models';
import { ROLES, ROLE_LABELS, Role } from '../../../core/auth/role';

export type User = Schemas['User'];

export interface RoleChangeData {
  user: User;
}

/** Choix du nouveau rôle d'un compte. Renvoie le rôle choisi, ou rien si annulé. */
@Component({
  selector: 'app-role-change-dialog',
  imports: [MatDialogModule, MatButtonModule, MatFormFieldModule, MatSelectModule],
  template: `
    <h2 mat-dialog-title>Modifier le rôle</h2>
    <mat-dialog-content>
      <p>
        Compte : <strong>{{ data.user.firstName }} {{ data.user.lastName }}</strong>
        ({{ data.user.email }})
      </p>
      <p>Rôle actuel : {{ labels[data.user.role] }}</p>
      <mat-form-field appearance="outline" class="field">
        <mat-label>Nouveau rôle</mat-label>
        <mat-select [value]="role()" (valueChange)="role.set($event)" data-testid="role-select">
          @for (option of roles; track option) {
            <mat-option [value]="option">{{ labels[option] }}</mat-option>
          }
        </mat-select>
      </mat-form-field>
      @if (warning(); as text) {
        <p class="warning" role="note">{{ text }}</p>
      }
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      <button mat-button type="button" mat-dialog-close>Annuler</button>
      <button
        mat-flat-button
        type="button"
        [disabled]="!changed()"
        [mat-dialog-close]="role()"
        data-testid="confirm-role"
      >
        Enregistrer
      </button>
    </mat-dialog-actions>
  `,
  styles: `
    .field {
      width: 100%;
    }
    .warning {
      margin: 0;
      padding: 12px;
      border-radius: 8px;
      background: var(--app-warning-container);
      color: var(--app-on-warning-container);
    }
  `,
})
export class RoleChangeDialog {
  protected readonly data = inject<RoleChangeData>(MAT_DIALOG_DATA);
  protected readonly roles = ROLES;
  protected readonly labels = ROLE_LABELS;
  protected readonly role = signal<Role>(this.data.user.role);
  protected readonly changed = computed(() => this.role() !== this.data.user.role);

  /** Les changements qui touchent aux droits d'administration méritent un avertissement. */
  protected readonly warning = computed(() => {
    if (!this.changed()) {
      return null;
    }
    if (this.role() === 'ADMIN') {
      return "Ce compte aura accès à l'administration : gestion des comptes et supervision.";
    }
    if (this.data.user.role === 'ADMIN') {
      return "Ce compte perdra l'accès à l'administration.";
    }
    return "Le nouveau rôle s'applique à la prochaine connexion de l'utilisateur.";
  });
}
