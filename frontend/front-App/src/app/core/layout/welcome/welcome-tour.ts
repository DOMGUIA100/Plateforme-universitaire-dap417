import { Component, Injectable, computed, inject, signal } from '@angular/core';
import { MatButtonModule } from '@angular/material/button';
import {
  MAT_DIALOG_DATA,
  MatDialog,
  MatDialogModule,
  MatDialogRef,
} from '@angular/material/dialog';
import { MatIconModule } from '@angular/material/icon';

import { Role } from '../../auth/role';
import { SessionService } from '../../auth/session.service';

export interface TourStep {
  icon: string;
  title: string;
  text: string;
}

/** Visite guidée par rôle (amélioration : prise en main). Courte : 3 à 4 écrans, chacun une idée. */
export const TOURS: Record<Role, TourStep[]> = {
  STUDENT: [
    {
      icon: 'route',
      title: 'Votre inscription en 5 étapes',
      text: "Profil, pièces, demande, paiement, validation. La barre « Mon parcours » en haut de chaque page montre l'étape en cours : cliquez dessus pour y aller.",
    },
    {
      icon: 'priority_high',
      title: 'Le menu vous signale ce qui attend',
      text: "Une pastille rouge à côté d'une entrée du menu (« 1 refusée », « À compléter ») indique une action de votre part.",
    },
    {
      icon: 'notifications',
      title: 'Vous êtes prévenu à chaque décision',
      text: 'La cloche en haut à droite affiche vos notifications : pièce vérifiée, paiement confirmé, inscription validée, notes publiées. Vous pouvez aussi les recevoir par e-mail.',
    },
    {
      icon: 'support_agent',
      title: 'En cas de problème',
      text: 'Chaque erreur dit quoi faire. Si elle persiste, copiez la « Référence » affichée et donnez-la au service concerné. Les questions fréquentes sont dans « Aide ».',
    },
  ],
  INSCRIPTION_AGENT: [
    {
      icon: 'assignment',
      title: 'La file des demandes',
      text: 'Les compteurs en haut filtrent la file en un clic. Les demandes les plus anciennes viennent en premier. Recherchez par matricule ou par formation.',
    },
    {
      icon: 'fact_check',
      title: 'Examiner un dossier',
      text: "Prenez la demande en charge, vérifiez chaque pièce (conforme, ou refusée avec un motif), puis validez ou rejetez. L'étudiant est prévenu automatiquement.",
    },
    {
      icon: 'label',
      title: 'Les repères de la file',
      text: "« Révisé » : l'étudiant a corrigé son dossier. « Réponse de l'étudiant » : il vous a écrit. « Frais payés » : la validation est possible. La page « À traiter », en tête du menu, rassemble ce qui vous attend.",
    },
  ],
  FINANCE_AGENT: [
    {
      icon: 'receipt_long',
      title: 'Les paiements à confirmer',
      text: "Les paiements en ligne sont confirmés automatiquement par l'opérateur. Les paiements en espèces ou par virement attendent votre confirmation, une fois l'argent reçu.",
    },
    {
      icon: 'warning',
      title: 'Les alertes financières',
      text: "Quand un dossier déjà payé est rejeté, une alerte apparaît : l'étudiant doit être remboursé.",
    },
    {
      icon: 'checklist',
      title: 'Ce qui vous attend',
      text: 'Le chiffre à côté de « Paiements » et « Alertes financières » dans le menu indique ce qui reste à traiter. La page « À traiter », en tête du menu, rassemble le tout.',
    },
  ],
  ACADEMIC_AGENT: [
    {
      icon: 'person_search',
      title: 'Saisir une note',
      text: "Recherchez l'étudiant par son nom ou son matricule, puis saisissez la note : elle reste un brouillon invisible pour l'étudiant.",
    },
    {
      icon: 'upload_file',
      title: 'Importer un fichier',
      text: 'Pour une classe entière, importez un fichier CSV (modèle téléchargeable). Les lignes valides sont enregistrées, les autres sont listées avec la raison.',
    },
    {
      icon: 'publish',
      title: 'Publier',
      text: 'La publication rend les notes visibles et prévient chaque étudiant. Une note publiée ne se modifie plus : vérifiez avant de confirmer.',
    },
  ],
  ADMIN: [
    {
      icon: 'manage_accounts',
      title: 'Comptes et rôles',
      text: 'Recherchez un compte et changez son rôle. Vous ne pouvez pas modifier votre propre rôle : demandez-le à un autre administrateur.',
    },
    {
      icon: 'monitor_heart',
      title: 'Santé des services',
      text: 'Si un écran affiche « Service indisponible », vérifiez ici quel service ne répond pas.',
    },
    {
      icon: 'assignment',
      title: 'Les écrans des agents',
      text: "Vous avez aussi accès aux demandes d'inscription, aux paiements et aux alertes, comme les agents.",
    },
  ],
};

/** Visite vue (terminée ou passée) : mémorisée par compte, sur cet appareil. */
const key = (userId: string) => `dap417.tour-done.${userId}`;

export function tourDone(userId: string): boolean {
  try {
    return localStorage.getItem(key(userId)) === '1';
  } catch {
    return true;
  }
}

export function markTourDone(userId: string): void {
  try {
    localStorage.setItem(key(userId), '1');
  } catch {
    // Stockage indisponible (navigation privée) : la visite sera proposée de nouveau, sans gêne.
  }
}

@Component({
  selector: 'app-welcome-tour',
  imports: [MatDialogModule, MatButtonModule, MatIconModule],
  template: `
    <h2 mat-dialog-title class="title">
      <mat-icon aria-hidden="true">{{ step().icon }}</mat-icon>
      {{ step().title }}
    </h2>
    <mat-dialog-content>
      <p data-testid="tour-text">{{ step().text }}</p>
      <p class="position" aria-live="polite">Écran {{ index() + 1 }} sur {{ steps.length }}</p>
    </mat-dialog-content>
    <mat-dialog-actions align="end">
      @if (!last()) {
        <button mat-button type="button" (click)="close()" data-testid="tour-skip">
          Passer la visite
        </button>
      }
      @if (index() > 0) {
        <button mat-stroked-button type="button" (click)="index.set(index() - 1)">Précédent</button>
      }
      @if (last()) {
        <button
          mat-flat-button
          type="button"
          (click)="close()"
          data-testid="tour-finish"
          cdkFocusInitial
        >
          C'est compris
        </button>
      } @else {
        <button
          mat-flat-button
          type="button"
          (click)="index.set(index() + 1)"
          data-testid="tour-next"
          cdkFocusInitial
        >
          Suivant
        </button>
      }
    </mat-dialog-actions>
  `,
  styles: `
    .title {
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .position {
      margin: 12px 0 0;
      color: var(--mat-sys-on-surface-variant);
      font: var(--mat-sys-body-small);
    }
  `,
})
export class WelcomeTour {
  protected readonly steps = inject<TourStep[]>(MAT_DIALOG_DATA);
  private readonly ref = inject(MatDialogRef<WelcomeTour>);
  protected readonly index = signal(0);
  protected readonly step = computed(() => this.steps[this.index()]);
  protected readonly last = computed(() => this.index() === this.steps.length - 1);

  protected close(): void {
    this.ref.close(true);
  }
}

/** Ouvre la visite du rôle connecté (bandeau ou menu du compte) et la mémorise comme vue. */
@Injectable({ providedIn: 'root' })
export class WelcomeTourLauncher {
  private readonly dialog = inject(MatDialog);
  private readonly session = inject(SessionService);
  private readonly version = signal(0);

  done(userId: string): boolean {
    this.version();
    return tourDone(userId);
  }

  open(): void {
    const session = this.session.session();
    if (!session) return;
    markTourDone(session.userId);
    this.version.update((v) => v + 1);
    this.dialog.open(WelcomeTour, {
      data: TOURS[session.role],
      width: '520px',
      maxWidth: 'calc(100vw - 32px)',
      ariaLabel: 'Visite guidée',
      autoFocus: 'dialog',
    });
  }
}

/**
 * Bandeau « Première visite ? » en tête des pages (agents et administrateur), jusqu'à ce que la
 * visite soit vue ou refusée. L'étudiant retrouve la visite dans le menu de son compte.
 * Jamais de fenêtre imposée à la connexion : l'utilisateur pressé n'est pas bloqué.
 */
@Component({
  selector: 'app-welcome-banner',
  imports: [MatButtonModule, MatIconModule],
  template: `
    @if (visible()) {
      <aside class="welcome" aria-label="Première visite" data-testid="tour-banner">
        <mat-icon aria-hidden="true">waving_hand</mat-icon>
        <p>
          <strong>Première visite ?</strong> Découvrez l'essentiel de votre espace en une minute.
        </p>
        <button mat-flat-button type="button" (click)="start()" data-testid="tour-start">
          Commencer la visite
        </button>
        <button mat-button type="button" (click)="dismiss()" data-testid="tour-dismiss">
          Plus tard
        </button>
      </aside>
    }
  `,
  styles: `
    .welcome {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 8px 12px;
      margin: 0 0 16px;
      padding: 10px 16px;
      border-radius: 12px;
      background: var(--mat-sys-tertiary-container);
      color: var(--mat-sys-on-tertiary-container);
    }
    p {
      flex: 1 1 240px;
      margin: 0;
    }
    @media print {
      .welcome {
        display: none;
      }
    }
  `,
})
export class WelcomeBanner {
  private readonly session = inject(SessionService);
  private readonly tour = inject(WelcomeTourLauncher);
  private readonly hidden = signal(false);
  protected readonly visible = computed(() => {
    const session = this.session.session();
    // L'étudiant a déjà sa carte d'accueil sur le tableau de bord : pas de second message.
    return (
      !this.hidden() && !!session && session.role !== 'STUDENT' && !this.tour.done(session.userId)
    );
  });

  protected start(): void {
    this.hidden.set(true);
    this.tour.open();
  }

  protected dismiss(): void {
    const userId = this.session.session()?.userId;
    if (userId) markTourDone(userId);
    this.hidden.set(true);
  }
}
