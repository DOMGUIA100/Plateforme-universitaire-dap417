import { DatePipe } from '@angular/common';
import { HttpClient, httpResource } from '@angular/common/http';
import { Component, DestroyRef, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import { MatDialog } from '@angular/material/dialog';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatIconModule } from '@angular/material/icon';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatSnackBar } from '@angular/material/snack-bar';
import { firstValueFrom } from 'rxjs';

import { Page } from '../../../core/api/api-models';
import { ROLES, ROLE_LABELS, Role } from '../../../core/auth/role';
import { SessionService } from '../../../core/auth/session.service';
import { toUserError } from '../../../core/errors/user-error';
import { AsyncData, AsyncState } from '../../../shared/ui/async-state/async-state';
import { ResponsiveTable, TableColumn } from '../../../shared/ui/responsive-table/responsive-table';
import { RoleChangeDialog, RoleChangeData, User } from './role-change-dialog';

export const SEARCH_DEBOUNCE_MS = 300;

/** Comptes et rôles (administrateur) : recherche, filtre par rôle, changement de rôle. */
@Component({
  selector: 'app-accounts-page',
  imports: [
    DatePipe,
    MatButtonModule,
    MatFormFieldModule,
    MatIconModule,
    MatInputModule,
    MatSelectModule,
    AsyncState,
    AsyncData,
    ResponsiveTable,
    TableColumn,
  ],
  templateUrl: './accounts-page.html',
  styleUrl: './accounts-page.scss',
})
export class AccountsPage {
  private readonly http = inject(HttpClient);
  private readonly dialog = inject(MatDialog);
  private readonly snackBar = inject(MatSnackBar);
  private readonly currentUserId = inject(SessionService).session()?.userId ?? null;

  protected readonly roles = ROLES;
  protected readonly roleLabels = ROLE_LABELS;

  protected readonly query = signal('');
  protected readonly roleFilter = signal<Role | null>(null);
  protected readonly pageIndex = signal(0);
  /** Compte dont le rôle est en cours d'enregistrement. */
  protected readonly saving = signal<string | null>(null);

  protected readonly users = httpResource<Page<User>>(() => {
    const params: Record<string, string | number> = { page: this.pageIndex(), size: 20 };
    const q = this.query();
    const role = this.roleFilter();
    if (q) {
      params['q'] = q;
    }
    if (role) {
      params['role'] = role;
    }
    return { url: '/api/auth/users', params };
  });

  protected readonly trackUser = (user: User) => user.id;

  private searchTimer: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    inject(DestroyRef).onDestroy(() => clearTimeout(this.searchTimer));
  }

  /** La recherche part après une courte pause de frappe, pas à chaque touche. */
  protected onSearch(value: string): void {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.pageIndex.set(0);
      this.query.set(value.trim());
    }, SEARCH_DEBOUNCE_MS);
  }

  /** État vide après une recherche : tout remettre à zéro en un clic. */
  protected clearFilters(input: HTMLInputElement): void {
    clearTimeout(this.searchTimer);
    input.value = '';
    this.pageIndex.set(0);
    this.query.set('');
    this.roleFilter.set(null);
  }

  protected onRoleFilter(role: Role | null): void {
    this.pageIndex.set(0);
    this.roleFilter.set(role);
  }

  /** Un administrateur ne peut pas modifier son propre rôle (il perdrait l'accès). */
  protected isSelf(user: User): boolean {
    return user.id === this.currentUserId;
  }

  protected async editRole(user: User): Promise<void> {
    const ref = this.dialog.open<RoleChangeDialog, RoleChangeData, Role>(RoleChangeDialog, {
      data: { user },
      width: '480px',
      maxWidth: '95vw',
    });
    const role = await firstValueFrom(ref.afterClosed());
    if (role && role !== user.role) {
      await this.saveRole(user, role);
    }
  }

  async saveRole(user: User, role: Role): Promise<void> {
    this.saving.set(user.id);
    try {
      await firstValueFrom(this.http.patch<User>(`/api/auth/users/${user.id}/role`, { role }));
      this.snackBar.open(
        `${user.firstName} ${user.lastName} est maintenant : ${ROLE_LABELS[role]}.`,
        'Fermer',
        { duration: 5000 },
      );
      this.users.reload();
    } catch (error) {
      const userError = toUserError(error);
      this.snackBar.open(`${userError.title} : ${userError.message}`, 'Fermer', {
        duration: 8000,
      });
    } finally {
      this.saving.set(null);
    }
  }
}
