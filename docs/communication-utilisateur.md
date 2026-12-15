# Communication entre l'interface et l'utilisateur

Ce document décrit les vingt améliorations faites pour que chaque utilisateur sache toujours ce qui se passe, ce qu'il peut faire et ce qui l'attend. Il couvre l'étudiant, les agents et l'administrateur. Toutes sont testées (Vitest et Playwright) ; les écrans nouveaux passent l'audit d'accessibilité WCAG 2.1 AA (axe-core).

## Comprendre où l'on est

| # | Amélioration | Où la voir |
|---|---|---|
| 1 | Accès refusé expliqué : page demandée, rôle exigé, rôle actuel, qui contacter, « Retour à mon espace » ou « Changer de compte » | Ouvrir une adresse d'un autre rôle |
| 2 | Le menu ne montre que les pages du rôle | Menu latéral |
| 8 | Barre « Mon parcours » de l'étudiant : étape n sur 5, lien vers l'étape en cours ; mise à jour après chaque action | En tête des pages étudiant |
| 10 | Visite guidée par rôle (3 ou 4 écrans) ; bandeau « Première visite ? » pour les agents ; rouvrable par le menu du compte | Menu du compte, « Visite guidée » |
| 17 | Page « À traiter » des agents : nouvelles demandes, réponses d'étudiants, validations suspendues, paiements à confirmer, alertes ouvertes | Agents, en tête du menu |
| 18 | Compteurs dans le menu des agents (« 4 à traiter », « 2 en attente », « 1 ouverte ») | Menu des agents |

## Comprendre une erreur

| # | Amélioration | Détail |
|---|---|---|
| 4 | Vocabulaire d'erreur unique, avec « Que faire ? » | Chaque code d'erreur des services a un titre et une action (`core/errors/error-guide.ts`) |
| 5 | Récapitulatif des erreurs en tête des formulaires | Chaque lien place le curseur dans le champ concerné |
| 6 | Référence de support expliquée et copiable | À donner au support : elle retrouve l'appel dans les journaux |
| 7 | Hors ligne, lent et indisponible distingués | Bandeau « Le service met plus de temps que d'habitude » après 5 s ; « ne cliquez pas une seconde fois » pendant un envoi |
| 9 | États vides avec une action | « Effacer les filtres », « Voir les alertes déjà traitées »… |

## Agir sans crainte

| # | Amélioration | Détail |
|---|---|---|
| 3 | Saisie conservée à l'expiration de la session | Message de l'agent, réponse de l'étudiant, coordonnées : remis en place après reconnexion |
| 11 | Confirmation avant une action définitive | Dit ce qui va se passer, qui est prévenu, et que l'action est définitive ; « Annuler » a le focus |
| 12 | « Tout marquer comme lu » annulable 6 s | Rien n'est envoyé avant la fin du délai |
| 13 | Boutons explicites, bloqués pendant l'action | « Marquer conforme », « Rejeter la demande… », « Téléchargement… » |
| 16 | Recherche d'un étudiant par nom ou matricule | Saisie des notes ; nouvelle route `GET /api/students/search?q=` (agents uniquement) |

## Comprendre les mots

| # | Amélioration | Détail |
|---|---|---|
| 14 | Aide sous les champs difficiles, avec un exemple | Année universitaire, code d'UE, crédits, note, date de naissance, adresse, e-mail |
| 15 | Statuts expliqués au survol et au clavier ; lexique dans l'aide | UE, crédits, moyenne pondérée, matricule, semestre, attestation |
| 19 | Formats et libellés cohérents | Date courte « 5 déc. 2026 », longue « 5 décembre 2026 à 10:30 » ; « OK » pour une confirmation, « Fermer » pour une erreur |
| 20 | Accessibilité vérifiée | Nouveaux écrans et boîtes de dialogue ajoutés à l'audit axe-core |

## Choix notables

- **Pas de fenêtre imposée à la connexion.** La visite guidée se propose par un bandeau que l'on peut refuser. L'étudiant garde sa carte d'accueil du tableau de bord, sans doublon.
- **« À traiter » n'est pas la page d'accueil.** Elle est en tête du menu, mais chaque rôle arrive toujours sur sa page habituelle (les liens et les tests existants restent valables).
- **Aucune nouvelle API pour « À traiter » et les compteurs.** Ils lisent les listes existantes ; une rubrique en panne n'empêche pas d'afficher les autres.
- **Brouillons propres au compte et à l'onglet** (`sessionStorage`), proposés une seule fois, périmés après 24 h.
