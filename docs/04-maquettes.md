# Maquettes : captures réelles de l'interface

Ces captures remplacent les maquettes dessinées du cahier (§11.3, figure 5). Elles sont prises **sur l'application elle-même**, avec les données du serveur simulé (exemples du contrat d'API), dans deux largeurs :

- **1280 px** : ordinateur, menu latéral fixe, tableaux ;
- **360 px** : téléphone d'entrée de gamme (exigences N9 et F02), menu replié, tableaux transformés en fiches.

Pour les régénérer : `cd frontend/front-App ; npm run captures`. Le script [`tests-e2e/captures.capture.ts`](../frontend/front-App/tests-e2e/captures.capture.ts) se trouve à côté des tests de bout en bout. Les captures suivent donc l'évolution de l'interface.

> Écrans du lot M4 et des pages M1 : connexion, création de compte, tableau de bord étudiant, notifications, comptes et rôles, santé des services, catalogue des composants. Les écrans de M2 (profil, pièces, inscription, dossier) et de M3 (paiements, résultats) s'ajouteront ici quand ils remplaceront les écrans provisoires.

## 1. Connexion

| Ordinateur (1280 px) | Téléphone (360 px) |
|---|---|
| ![Connexion, ordinateur](captures/1280/01-connexion.png) | ![Connexion, téléphone](captures/360/01-connexion.png) |

Page de connexion du lot M1 (`/connexion`) : adresse e-mail et mot de passe envoyés à `POST /api/auth/login` à travers la Gateway ; la session est ouverte avec le vrai jeton RS256 et l'utilisateur arrive sur l'accueil de son rôle (ou revient à la page qu'il avait demandée). Après une session expirée, un message l'explique. Le panneau « Connexion de démonstration » n'existe qu'en développement : il est chargé à la demande (`@defer`) et absent du build de production.

| Identifiants refusés (401) | Champs vides |
|---|---|
| ![Connexion refusée](captures/1280/01c-connexion-refusee.png) | ![Champs vides](captures/1280/01b-connexion-champs-obligatoires.png) |

Refus : message générique (sans dire si le compte existe), mot de passe vidé, focus sur le message. Champs vides : erreurs sous les champs, rattachées au champ pour les lecteurs d'écran, focus sur le premier champ en erreur, aucun envoi.

### 1 bis. Création de compte étudiant

| Ordinateur (1280 px) | Téléphone (360 px) |
|---|---|
| ![Création de compte, ordinateur](captures/1280/01d-creation-de-compte.png) | ![Création de compte, téléphone](captures/360/01d-creation-de-compte.png) |

`/inscription` : prénom, nom, adresse e-mail, mot de passe (8 caractères au moins, 72 octets au plus) et confirmation, vérifiés avant l'envoi à `POST /api/auth/register`. Une adresse déjà utilisée (409) est signalée sous le champ avec un lien « Se connecter avec ce compte » ; les erreurs 422 du serveur s'affichent sous les champs concernés. Après la création, la session étudiante est ouverte avec le message « Votre compte est créé. Bienvenue ! ».

## 2. Tableau de bord étudiant

| Ordinateur | Téléphone |
|---|---|
| ![Tableau de bord, ordinateur](captures/1280/02-tableau-de-bord.png) | ![Tableau de bord, téléphone](captures/360/02-tableau-de-bord.png) |

- La **chronologie du dossier** reprend les états du cahier (§6). Elle est horizontale sur ordinateur et verticale sur téléphone, avec l'étape courante annoncée aux lecteurs d'écran.
- La **prochaine action** est calculée à partir de la demande et des paiements : faire une demande, compléter les pièces, payer, suivre le dossier ou voir les résultats.
- Le **badge** de la cloche indique le nombre de notifications non lues.

## 3. Panne d'un service (scénario 7, exigence N6)

| Ordinateur | Téléphone |
|---|---|
| ![Paiements en panne, ordinateur](captures/1280/03-tableau-de-bord-paiements-en-panne.png) | ![Paiements en panne, téléphone](captures/360/03-tableau-de-bord-paiements-en-panne.png) |

Le service Paiements répond 503. **Seule sa carte est en erreur** ; le dossier et les notifications restent consultables. Le message vient du service : « votre dossier n'a pas été modifié ». La référence permet de retrouver la requête dans les journaux (N3), et « Réessayer » relance uniquement l'appel en échec.

## 4. Notifications

| Ordinateur | Téléphone |
|---|---|
| ![Notifications, ordinateur](captures/1280/04-notifications.png) | ![Notifications, téléphone](captures/360/04-notifications.png) |

Filtre « Non lues », lien vers la page concernée par chaque événement, et « Marquer comme lue ». Un double clic n'envoie qu'une requête.

## 5. Menu sur téléphone

![Menu ouvert sur téléphone](captures/360/05-menu-telephone.png)

Sous 768 px, le menu devient un tiroir, ouvert par le bouton en haut à gauche et refermé après chaque navigation.

## 6. Comptes et rôles (administrateur)

| Ordinateur | Téléphone |
|---|---|
| ![Comptes, ordinateur](captures/1280/06-comptes-et-roles.png) | ![Comptes, téléphone](captures/360/06-comptes-et-roles.png) |

Le même composant affiche un tableau sur ordinateur et des fiches empilées sur téléphone, sans défilement horizontal (F02). La sémantique de tableau est conservée pour les lecteurs d'écran.

| Ordinateur | Téléphone |
|---|---|
| ![Changement de rôle, ordinateur](captures/1280/07-changement-de-role.png) | ![Changement de rôle, téléphone](captures/360/07-changement-de-role.png) |

Le changement de rôle passe par une confirmation. Un avertissement s'affiche si l'accès à l'administration est donné ou retiré, et l'administrateur ne peut pas modifier son propre rôle.

## 7. Santé des services (administrateur)

| Ordinateur | Téléphone |
|---|---|
| ![Santé, ordinateur](captures/1280/08-sante-des-services.png) | ![Santé, téléphone](captures/360/08-sante-des-services.png) |

L'écran montre l'état de chaque service vu par la Gateway, avec le temps de réponse. Il s'actualise toutes les 30 secondes. Pendant la démonstration de panne (§15.1, 4:00-6:00), on y voit Paiements passer en « Indisponible ».

## 8. Catalogue des composants (développement)

| Ordinateur | Téléphone |
|---|---|
| ![Catalogue, ordinateur](captures/1280/09-catalogue-des-composants.png) | ![Catalogue, téléphone](captures/360/09-catalogue-des-composants.png) |

Ce catalogue présente les composants partagés, réutilisés par les 4 membres : les 4 états d'un écran, le tableau adaptatif, les badges de statut et la chronologie. On y choisit la situation simulée (données, vide, lent, panne, réseau coupé).

## 9. Accès refusé (scénario 8)

| Ordinateur | Téléphone |
|---|---|
| ![Accès refusé, ordinateur](captures/1280/10-acces-refuse.png) | ![Accès refusé, téléphone](captures/360/10-acces-refuse.png) |

Un étudiant qui ouvre l'administration est arrêté par l'interface. Ce contrôle sert le confort de l'utilisateur ; la vraie protection est le 403 renvoyé par chaque service (S02, S03, voir le rapport de tests).

## Règles d'interface appliquées

| Règle (cahier §11.2, N9) | Mise en œuvre | Vérification |
|---|---|---|
| 4 états par écran | Composant `<app-async-state>` : chargement, données, aucune donnée (distinct d'une erreur), erreur avec « Réessayer » | Tests unitaires et E2E (panne, lenteur, réseau coupé) |
| Utilisable dès 360 px | Menu en tiroir, tableaux en fiches, aucune largeur fixe | E2E F02 : `scrollWidth <= clientWidth` sur chaque écran |
| Clavier et contrastes | Lien d'évitement, focus visible, contraste au moins 4,5:1, texte toujours associé à la couleur des statuts | axe-core WCAG 2.1 AA sur chaque écran, ordinateur et téléphone |
| Erreurs sans fuite technique (N4) | Seul le `detail` des erreurs prévues (4xx, 503) est affiché ; message générique pour les autres erreurs serveur | Tests unitaires de `toUserError` |
