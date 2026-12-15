# Routes des services Étudiants et Inscriptions (M2)

> Le contrat de référence de l'équipe est [`docs/api/openapi.yaml`](../api/openapi.yaml) (avec [`CONVENTIONS.md`](../api/CONVENTIONS.md)) : ce résumé en reprend les routes du lot M2. Depuis l'extérieur, tout passe par la Gateway ; les ports 8082 et 8083 ne sont joignables que sur le réseau Docker.

Les chemins anglais `/api/students` et `/api/enrollments` sont les chemins canoniques utilisés par la Gateway et les nouveaux écrans.

## Étudiants (student-service, 8082)

| Méthode | Chemin canonique | Accès | Résultat principal |
|---|---|---|---|
| POST | `/api/students/profile` | STUDENT | 201 + profil et matricule |
| GET | `/api/students/me` | STUDENT | 200 + son profil |
| PATCH | `/api/students/me` | STUDENT | 200 + profil ; téléphone et adresse seulement (vide = effacé) |
| GET | `/api/students/{userId}` | propriétaire / INSCRIPTION_AGENT / ADMIN | 200 ou 403 |
| POST | `/api/students/me/documents` | STUDENT, multipart | 201 + métadonnées de pièce |
| GET | `/api/students/{userId}/documents` | propriétaire / agent autorisé | 200 + pièces |
| GET | `/api/students/documents/{documentId}/download` | propriétaire / agent autorisé | 200 fichier binaire |
| PATCH | `/api/students/documents/{documentId}/review` | INSCRIPTION_AGENT / ADMIN | 200 + statut / motif |
| GET | `/api/students/internal/{userId}/dossier-summary` | service interne + X-Internal-Service-Token | 200 + `missingDocs` (pièces absentes ou refusées), `allDocsCompliant` (4 pièces vérifiées conformes) |

Le POST multipart utilise `docType` (CNI, BACCALAUREAT, RELEVE_NOTES, PHOTO) et `file`. Le serveur limite à 5 Mo, autorise PDF/JPEG/PNG, vérifie la signature binaire et stocke le fichier hors de PostgreSQL.

## Inscriptions (enrollment-service, 8083)

| Méthode | Chemin canonique | Accès | Résultat principal |
|---|---|---|---|
| GET | `/api/formations` | public (sans jeton) | 200 + formations actives et ouvertes : celles dont la date limite `closesOn` (incluse, heure de Douala) est passée ne sont plus listées, et `POST /api/enrollments` les refuse (422 `ENROLLMENT_CLOSED`) |
| POST | `/api/enrollments` | STUDENT | 201 + statut initial |
| GET | `/api/enrollments` | INSCRIPTION_AGENT / ADMIN | 200 + page filtrée (`status`, `academicYear`, `q` matricule/formation, `sort=oldest` par défaut ou `newest`) |
| GET | `/api/enrollments/stats` | INSCRIPTION_AGENT / ADMIN | 200 + nombre de demandes par statut |
| GET | `/api/enrollments/my` | STUDENT | 200 + ses demandes paginées |
| GET | `/api/enrollments/{id}` | propriétaire / agent | 200 + demande et historique |
| GET | `/api/enrollments/{id}/history` | propriétaire / agent | 200 + chronologie |
| PATCH | `/api/enrollments/{id}/take` | INSCRIPTION_AGENT / ADMIN | 200, SOUMIS → EN_COURS_VERIFICATION |
| PATCH | `/api/enrollments/{id}/decide` | INSCRIPTION_AGENT / ADMIN | 200, validation ou rejet |
| POST | `/api/enrollments/{id}/messages` | INSCRIPTION_AGENT / ADMIN | 201, message libre à l'étudiant : tracé dans l'historique (`kind` = `MESSAGE`, statut inchangé) et notifié (`ENROLLMENT_MESSAGE`) |
| POST | `/api/enrollments/{id}/replies` | STUDENT (propriétaire) | 201, réponse de l'étudiant au message de l'agent (`kind` = `REPLY`) ; 409 `NO_MESSAGE_TO_REPLY` si l'agent n'a pas écrit, 409 `FINAL_STATE` si décidée. La file signale la réponse (`studentRepliedAt`) jusqu'à ce que l'agent écrive ou change le statut |
| POST | `/api/enrollments/{id}/resubmit` | propriétaire | 200, INCOMPLET → SOUMIS |
| POST | `/api/enrollments/internal/document-reviewed` | service interne + X-Internal-Service-Token | 204 ; pièce refusée → demande active INCOMPLET, pièce acceptée sans manque → SOUMIS |

La réponse `Enrollment` porte `resubmittedAt` : date de la dernière soumission à nouveau après INCOMPLET. L'agent voit ainsi « Révisé » ou « Nouveau » dans la file. Elle porte aussi `reviewerId`, `reviewerName` (claim `name` du jeton, à défaut l'e-mail) et `takenAt`, fixés par `take` : la file affiche « Pris par Paul N. » et la fiche « En cours chez Paul N. depuis … ». Un second agent qui tente `take` reçoit 409 « déjà prise en charge par … ». Le service Étudiants appelle la route interne après chaque contrôle de pièce (best effort, après commit).

Soumission :

```json
{
  "formationId": "11111111-1111-4111-8111-111111111111",
  "academicYear": "2026-2027",
  "type": "INSCRIPTION"
}
```

Décision :

```json
{"decision":"VALIDER"}
```

ou :

```json
{"decision":"REJETER","reason":"Pièce justificative non conforme."}
```

Le paiement doit être `CONFIRME` pour valider. Si Paiements ne répond pas en 1 seconde, réponse 503 et statut inchangé `EN_COURS_VERIFICATION` (cahier final p.5 et p.14). Un rejet reste possible : il est enregistré avec la mention « paiement non vérifié » et le signalement financier part plus tard (outbox).

### Relances automatiques (amélioration 21)

Chaque matin à 8 h (heure de Douala), `ReminderService` envoie par le service Notifications :

- à l'étudiant dont le dossier est `INCOMPLET` depuis 3 jours, puis 7 jours, un rappel `ENROLLMENT_REMINDER` (application et e-mail). Il y a une seule relance par palier. Le compteur `incomplete_reminders` est remis à 0 à chaque changement de statut.
- à l'agent des inscriptions, un récapitulatif `AGENT_DIGEST` : nombre de demandes `SOUMIS`, `EN_COURS_VERIFICATION` ou `A_VERIFIER` depuis plus de 3 jours, par statut, avec la plus ancienne.

Amélioration 22 : l'étudiant dont le dossier est encore `INCOMPLET` 3 jours avant la clôture de sa formation reçoit aussi un rappel, une seule fois (`closing_reminder_sent`). Les formations de démonstration 2026-2027 ferment le 28 février 2027 (migration V11).

La date de référence est `statusChangedAt`, l'entrée dans le statut actuel. Variables : `REMINDERS_ENABLED` (vrai par défaut), `REMINDERS_CRON` (`0 0 8 * * *`), `REMINDERS_ZONE`, `ENROLLMENT_AGENT_USER_ID` et `ENROLLMENT_AGENT_EMAIL`, qui désignent le destinataire du récapitulatif. Sans `ENROLLMENT_AGENT_USER_ID`, le récapitulatif est seulement journalisé.

## Format d'erreur

Les erreurs applicatives et de sécurité utilisent `application/problem+json` avec `title`, `status`, `detail`, `instance`, `path`, `correlationId` et `errors` (`field`, `message`). JSON mal formé : 400 `INVALID_REQUEST`; validation de champ : 422; doublon/état final : 409; accès interdit : 403; partenaire indisponible : 503.

## Pagination

Les listes renvoient `{content, page:{size, number, totalElements, totalPages}}`, page par défaut de 20 éléments.
