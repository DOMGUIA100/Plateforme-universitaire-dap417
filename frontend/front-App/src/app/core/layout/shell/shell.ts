import { BreakpointObserver } from '@angular/cdk/layout';
import {
  Component,
  DestroyRef,
  ElementRef,
  computed,
  inject,
  isDevMode,
  viewChild,
  signal,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { MatBadgeModule } from '@angular/material/badge';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatListModule } from '@angular/material/list';
import { MatMenuModule } from '@angular/material/menu';
import { MatSidenav, MatSidenavModule } from '@angular/material/sidenav';
import { MatToolbarModule } from '@angular/material/toolbar';
import { NavigationEnd, Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';

import { ROLE_LABELS } from '../../auth/role';
import { WelcomeBanner, WelcomeTourLauncher } from '../welcome/welcome-tour';
import { StudentJourney } from '../../../features/student/journey/student-journey';
import { SessionExpiry } from '../../auth/session-expiry';
import { SessionService } from '../../auth/session.service';
import { UnreadCountService } from '../../notifications/unread-count.service';
import { APP_NAME } from '../page-title.strategy';
import { AttentionBadgesService } from '../attention-badges.service';
import { navigationFor } from '../navigation';
import { DisplayPreferencesService, ThemeChoice } from '../display-preferences';

/** Sous 768 px : menu compact (tiroir) ; au-delà : menu latéral fixe (cahier §11.2). */
export const HANDSET_QUERY = '(max-width: 767.98px)';

/** Fréquence d'actualisation du badge de notifications (onglet visible uniquement). */
export const UNREAD_POLL_MS = 60_000;

@Component({
  selector: 'app-shell',
  imports: [
    WelcomeBanner,
    SessionExpiry,
    StudentJourney,
    RouterOutlet,
    RouterLink,
    RouterLinkActive,
    MatToolbarModule,
    MatSidenavModule,
    MatListModule,
    MatIconModule,
    MatButtonModule,
    MatBadgeModule,
    MatMenuModule,
  ],
  templateUrl: './shell.html',
  styleUrl: './shell.scss',
})
export class Shell {
  protected readonly display = inject(DisplayPreferencesService);
  protected readonly themeChoices: readonly { value: ThemeChoice; label: string }[] = [
    { value: 'auto', label: 'Thème du système' },
    { value: 'light', label: 'Thème clair' },
    { value: 'dark', label: 'Thème sombre' },
  ];
  private readonly router = inject(Router);
  protected readonly tour = inject(WelcomeTourLauncher);
  private readonly session = inject(SessionService);
  private readonly unread = inject(UnreadCountService);
  private readonly attention = inject(AttentionBadgesService);
  /** Repères du menu : pièces refusées, dossier à compléter, notifications non lues. */
  protected readonly badges = this.attention.badges;

  private readonly drawer = viewChild.required<MatSidenav>('drawer');
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');

  protected readonly appName = APP_NAME;
  protected readonly devMode = isDevMode();
  protected readonly displayName = this.session.displayName;
  protected readonly roleLabel = computed(() => {
    const role = this.session.role();
    return role ? ROLE_LABELS[role] : '';
  });
  protected readonly isStudent = computed(() => this.session.role() === 'STUDENT');
  protected readonly unreadCount = this.unread.count;
  protected readonly notificationsLabel = computed(() => {
    const count = this.unreadCount();
    if (count === 0) {
      return 'Notifications, aucune non lue';
    }
    return `Notifications, ${count} non lue${count > 1 ? 's' : ''}`;
  });
  protected readonly navItems = computed(() => navigationFor(this.session.role()));
  private readonly url = signal(this.router.url);
  /** « Mon parcours » sur chaque page de l'étudiant ; le tableau de bord en montre déjà le détail. */
  protected readonly showJourney = computed(
    () => this.isStudent() && this.url().startsWith('/etudiant/'),
  );

  private readonly breakpoints = inject(BreakpointObserver);
  /**
   * Valeur initiale lue immédiatement : sans elle, le téléphone afficherait d'abord
   * le menu fixe de 264 px puis le replierait (débordement horizontal visible, F02).
   */
  protected readonly isHandset = toSignal(
    this.breakpoints.observe(HANDSET_QUERY).pipe(map((state) => state.matches)),
    { initialValue: this.breakpoints.isMatched(HANDSET_QUERY) },
  );

  constructor() {
    // Sur téléphone, le tiroir se referme après chaque navigation.
    this.router.events.pipe(filter((event) => event instanceof NavigationEnd)).subscribe(() => {
      this.url.set(this.router.url);
      // Après un dépôt ou une soumission, les repères du menu suivent sans attendre l'actualisation.
      this.attention.refresh();
      if (this.isHandset()) {
        void this.drawer().close();
      }
    });

    const timer = setInterval(() => {
      if (this.isStudent() && document.visibilityState === 'visible') {
        this.unread.refresh();
        this.attention.refresh();
      }
    }, UNREAD_POLL_MS);
    inject(DestroyRef).onDestroy(() => clearInterval(timer));
  }

  /** Lien d'évitement : place le focus clavier sur le contenu principal. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  protected logout(): void {
    this.session.end();
    void this.router.navigateByUrl('/connexion');
  }
}
