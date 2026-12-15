# Communication entre les services

Ce document décrit tous les appels entre les services. Ils passent par le réseau interne Docker et sont protégés par l'en-tête `X-Internal-Service-Token`. Le jeton est comparé en temps constant ; s'il manque ou s'il est faux, la réponse est 403. La Gateway refuse toute route `/internal/` qui vient de l'extérieur.

## Les appels

| Appelant → appelé | Route | Moment | En cas de panne de l'appelé |
|---|---|---|---|
| Gateway → tous | `/api/**` (routage), santé des 6 services | Chaque requête | 503 ou 504 avec un message clair |
| Étudiants → Inscriptions | `POST /api/enrollments/internal/document-reviewed` | Pièce vérifiée par l'agent | Best effort, journalisé |
| Étudiants → Notifications | `POST /api/notifications/internal` | Pièce acceptée ou refusée | Best effort |
| Inscriptions → Étudiants | `GET /api/students/internal/{userId}/dossier-summary` | Soumission et validation (pièces conformes, RG2) | Refus explicite (503) |
| Inscriptions → Paiements | `GET /api/payments/internal/by-enrollment/{id}` | Validation (paiement confirmé, RG1) | Refus explicite (503) |
| Inscriptions → Paiements | `POST /api/payments/internal/flag-rejected-enrollment` | Rejet d'un dossier déjà payé (scénario 4) | Best effort |
| Inscriptions → Notifications | `POST /api/notifications/internal` | Chaque changement d'état | Best effort |
| **Paiements → Inscriptions** | `GET /api/enrollments/internal/{id}/payment-context` | **Avant chaque paiement** : propriétaire, statut, frais | **503 : rien n'est créé ni débité** |
| **Paiements → Inscriptions** | `POST /api/enrollments/internal/payment-confirmed` | **Paiement confirmé** (opérateur ou caisse) | Best effort ; la validation relit Paiements de toute façon |
| Paiements → Paiements | `POST /api/payments/callback` (HMAC) | Rappel de l'opérateur simulé | Rappel rejoué par l'opérateur |
| Paiements → Notifications | `POST /api/notifications/internal` | Paiement confirmé ou refusé | Best effort |
| **Résultats → Étudiants** | `GET /api/students/internal/{userId}/dossier-summary` | **Saisie et import d'une note** (étudiant connu ?) ; adresse e-mail pour la notification | **Saisie : 503, rien n'est enregistré** ; notification : envoyée sans e-mail |
| Résultats → Notifications | `POST /api/notifications/internal` | Publication des notes | Best effort, asynchrone |

Les lignes en gras ont été ajoutées pour fermer trois trous :

1. **Paiements acceptait n'importe quelle demande et n'importe quel montant.** Il interroge maintenant Inscriptions et refuse dans quatre cas :
   - la demande appartient à un autre étudiant : 403 ;
   - la demande est close : 409 `ENROLLMENT_CLOSED` ;
   - la demande est inconnue : 404 `ENROLLMENT_NOT_FOUND` ;
   - le montant diffère des frais : 422 `AMOUNT_MISMATCH`, avec le montant attendu dans le message.

   Hors production, les montants de test de l'opérateur simulé (50000 à 50004) restent permis, avec `PAYMENT_TEST_AMOUNTS=true`. La production les refuse (`false`).
2. **Inscriptions n'apprenait un paiement qu'au moment de la validation.** Paiements prévient maintenant Inscriptions dès la confirmation. La demande garde alors la référence (`paymentRef`) et son historique reçoit une entrée « Frais d'inscription payés » (type `PAYMENT`). L'agent voit le badge « Frais payés » dans sa file.
3. **Résultats acceptait une note pour un identifiant inconnu**, que personne n'aurait jamais vue. La note est maintenant refusée (422 `UNKNOWN_STUDENT`). À l'import CSV, la ligne est rejetée avec le même message ; le contrôle est fait une seule fois par étudiant et par fichier.

## Vérification

- Tests des services, passés :
  - Inscriptions : 37 tests ;
  - Paiements : 10 tests ;
  - Résultats : 7 tests.
- Tests unitaires du front : 245 tests Vitest, passés.
- Pile isolée réelle (`m3test`) :
  - 16 contrôles par l'API, tous réussis ;
  - Inscriptions arrêtée : le paiement reçoit 503 `DEPENDENCY_UNAVAILABLE` et n'est pas enregistré ;
  - e2e réels : 8 réussis, 1 ignoré (HTTPS).
- E2E sur maquette Prism : 248 réussis, 2 ignorés.
