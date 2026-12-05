# Contrats REST — Membre 2

Les réponses sont en JSON. UUID est utilisé pour `userId`, `studentId`, `enrollmentId` et `formationId`.

## Student Service — `http://localhost:8082`

| Méthode | URI | Accès | Fonction |
|---|---|---|---|
| POST | `/api/students/profile` | Étudiant | Créer son profil (201) |
| GET | `/api/students/me` | Étudiant | Consulter son profil |
| GET | `/api/students/{userId}` | Propriétaire / agent / admin | Consulter un profil, sinon 403 |
| POST | `/api/students/me/documents` | Étudiant, multipart `docType` + `file` | Déposer une pièce (201) |
| GET | `/api/students/{userId}/documents` | Propriétaire / agent / admin | Lister les pièces |
| GET | `/api/students/documents/{docId}/download` | Propriétaire / agent / admin | Télécharger une pièce |
| PATCH | `/api/students/documents/{docId}/review` | Agent / admin | Marquer CONFORME ou NON_CONFORME |
| GET | `/api/students/internal/{userId}/dossier-summary` | Interne seulement | Résumé de complétude pour Enrollment |

Résumé interne :

```json
{
  "studentId": "UUID",
  "userId": "UUID",
  "matricule": "ETU-2026-ABC12345",
  "fullName": "Amina MANGA",
  "email": "etudiant@univ.test",
  "missingDocs": ["RELEVE_NOTES"],
  "allDocsCompliant": false
}
```

En-tête obligatoire sur l'endpoint interne : `X-Internal-Service-Token`.

## Enrollment Service — `http://localhost:8083`

| Méthode | URI | Accès | Fonction |
|---|---|---|---|
| GET | `/api/formations` | Authentifié | Formations actives |
| POST | `/api/enrollments` | Étudiant | Soumettre inscription/réinscription (201) |
| GET | `/api/enrollments/my?page=0&size=20` | Étudiant | Ses demandes, pagination |
| GET | `/api/enrollments/{id}` | Propriétaire / agent / admin | Consulter une demande, sinon 403 |
| GET | `/api/enrollments/{id}/history` | Propriétaire / agent / admin | Voir les changements d’état et les correlationId |
| GET | `/api/enrollments?status=SOUMIS&page=0&size=20` | Agent / admin | File des demandes |
| PATCH | `/api/enrollments/{id}/take` | Agent / admin | SOUMIS → EN_COURS_VERIFICATION |
| PATCH | `/api/enrollments/{id}/decide` | Agent / admin | VALIDER ou REJETER avec motif |
| POST | `/api/enrollments/{id}/resubmit` | Propriétaire | INCOMPLET → SOUMIS si pièces conformes |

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

ou

```json
{"decision":"REJETER","reason":"Pièce justificative non conforme."}
```

## Codes HTTP attendus

| Code | Signification dans ce périmètre |
|---|---|
| 200 | Lecture ou mise à jour réussie |
| 201 | Profil, pièce ou demande créée |
| 400 | Format / valeur invalide |
| 401 | JWT absent ou invalide (profil d'équipe) |
| 403 | Rôle interdit ou tentative d'accès à une donnée d'autrui |
| 404 | Ressource inconnue |
| 409 | Demande active en double, état final, paiement non confirmé |
| 413 | Fichier trop volumineux |
| 422 | Dossier incomplet ou motif obligatoire absent |
| 503 | Service partenaire indisponible / timeout de 3 secondes |

Toutes les erreurs utilisent `timestamp`, `status`, `error`, `message`, `path`, `correlationId` et `fieldErrors`. Aucune stacktrace ou erreur SQL brute n'est renvoyée.
