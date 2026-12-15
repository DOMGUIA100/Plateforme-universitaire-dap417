import { Role } from '../auth/role';

export interface NavItem {
  label: string;
  /** Nom d'icône Material Symbols. */
  icon: string;
  path: string;
  roles: readonly Role[];
  /** Écran pas encore livré : le menu affiche « Bientôt » (retirer quand l'écran réel arrive). */
  soon?: boolean;
  /** Entrée affichée en tête du menu mais qui n'est pas la page d'accueil du rôle. */
  notHome?: boolean;
}

/**
 * Menu de l'application (cahier §11.1). L'ordre est celui de l'affichage.
 * Chaque chemin doit correspondre à une route protégée par les mêmes rôles
 * (vérifié par navigation.spec.ts).
 */
export const NAV_ITEMS: readonly NavItem[] = [
  // Étudiant
  { label: 'Tableau de bord', icon: 'dashboard', path: '/etudiant', roles: ['STUDENT'] },
  { label: 'Mon profil', icon: 'person', path: '/etudiant/profil', roles: ['STUDENT'] },
  { label: 'Mes pièces', icon: 'folder_open', path: '/etudiant/pieces', roles: ['STUDENT'] },
  { label: 'Inscription', icon: 'how_to_reg', path: '/etudiant/inscription', roles: ['STUDENT'] },
  { label: 'Mon dossier', icon: 'timeline', path: '/etudiant/dossier', roles: ['STUDENT'] },
  { label: 'Paiements', icon: 'payments', path: '/etudiant/paiements', roles: ['STUDENT'] },
  { label: 'Résultats', icon: 'school', path: '/etudiant/resultats', roles: ['STUDENT'] },
  {
    label: 'Notifications',
    icon: 'notifications',
    path: '/etudiant/notifications',
    roles: ['STUDENT'],
  },
  { label: 'Aide', icon: 'help', path: '/etudiant/aide', roles: ['STUDENT'] },
  // Agents
  {
    label: 'À traiter',
    icon: 'inbox',
    path: '/agent/a-traiter',
    roles: ['INSCRIPTION_AGENT', 'FINANCE_AGENT', 'ADMIN'],
    notHome: true,
  },
  {
    label: "Demandes d'inscription",
    icon: 'assignment',
    path: '/agent/inscriptions',
    roles: ['INSCRIPTION_AGENT', 'ADMIN'],
  },
  {
    label: 'Paiements',
    icon: 'receipt_long',
    path: '/agent/paiements',
    roles: ['FINANCE_AGENT', 'ADMIN'],
  },
  {
    label: 'Alertes financières',
    icon: 'warning',
    path: '/agent/alertes',
    roles: ['FINANCE_AGENT', 'ADMIN'],
  },
  { label: 'Saisie des notes', icon: 'edit_note', path: '/agent/notes', roles: ['ACADEMIC_AGENT'] },
  {
    label: 'Publication des notes',
    icon: 'publish',
    path: '/agent/publication',
    roles: ['ACADEMIC_AGENT'],
  },
  // Administration
  { label: 'Comptes et rôles', icon: 'manage_accounts', path: '/admin/comptes', roles: ['ADMIN'] },
  { label: 'Santé des services', icon: 'monitor_heart', path: '/admin/sante', roles: ['ADMIN'] },
];

export function navigationFor(role: Role | null): NavItem[] {
  return role === null ? [] : NAV_ITEMS.filter((item) => item.roles.includes(role));
}

/** Page d'accueil de chaque rôle : la première entrée de son menu (hors « À traiter »). */
export function homePathFor(role: Role): string {
  return navigationFor(role).find((item) => !item.notHome)?.path ?? '/acces-refuse';
}
