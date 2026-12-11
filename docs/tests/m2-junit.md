# Tests JUnit des services Étudiants et Inscriptions (M2)

Exécutés par M4 le 06/12/2026 sur la branche `membre-2` (commit `3fa904e`), dans la copie d'intégration :

```powershell
cd .integration/membre-2/dap417-membre2
mvn -B -pl backend/student-service,backend/enrollment-service -am test
```

Environnement : Java 23, Maven 3.9, Docker Desktop. `EnrollmentOrchestrationTest` utilise un **vrai PostgreSQL** (Testcontainers). Les appels vers Étudiants, Paiements et Notifications y sont **simulés par Mockito**.

**Résultat : BUILD SUCCESS — 15 tests, 0 échec, 0 erreur, 0 ignoré.**

| Classe | Test | Ce qu'il vérifie | Test du catalogue (§12.2) | Résultat |
|---|---|---|---|---|
| `EnrollmentStatusTest` | `incompleteCannotBeValidated` | INCOMPLET → VALIDE refusé ; INCOMPLET → SOUMIS permis | U01 (RG2) | réussi |
| | `valideAndRejeteAreFinal` | VALIDE et REJETE sont finaux | U01, scénario 6 | réussi |
| | `paymentFailureCanMoveToAVerifierAndLaterBeValidated` | EN_COURS → A_VERIFIER → VALIDE permis | RG1 | réussi |
| `EnrollmentOrchestrationTest` | `rejectionRequiresAReason` | Rejet avec un motif vide refusé (« motif obligatoire »), état inchangé | U02 | réussi |
| | `validatedEnrollmentCannotBeDecidedTwice` | Seconde décision sur un dossier VALIDE refusée (« ne peut plus être modifiée ») | A04, scénario 6 | réussi |
| | `incompleteFolderCannotBeValidated` | Dossier sans toutes ses pièces : créé INCOMPLET, validation refusée | RG2 | réussi |
| | `unconfirmedPaymentCannotValidateEnrollment` | Paiement EN_ATTENTE : validation refusée, état inchangé | RG1 | réussi |
| | `paymentOutageLeavesEnrollmentInAVerifierAndCanBeRetried` | Paiements en panne : erreur, dossier en A_VERIFIER ; validé après retour du paiement CONFIRME | R01 côté service, scénario 7 | réussi |
| | `rejectionAfterConfirmedPaymentKeepsPaymentReferenceAndRaisesFinanceAlert` | Rejet après paiement : REJETE, référence de paiement gardée, alerte Paiements et notification financière envoyées | I03, scénario 4 | réussi |
| | `rg6RejectsSecondActiveRequestForSameYear` | Seconde demande active la même année refusée | A05 (RG6) | réussi |
| | `studentCannotReadAnotherStudentsEnrollment` | Un étudiant ne lit pas la demande d'un autre | S03 (RG3) | réussi |
| `DocumentComplianceTest` | `allFourRequiredDocumentsMustBeConforming` | Les 4 pièces obligatoires doivent être conformes | RG2 | réussi |
| | `latestUploadForEachTypeIsUsed` | La dernière pièce déposée de chaque type est retenue | — | réussi |
| `DocumentStorageServiceTest` | `storesPdfWithGeneratedNameInsideStudentDirectory` | Fichier rangé sous un nom généré, dans le dossier de l'étudiant | N3 | réussi |
| | `refusesUnknownMimeType` | Type de fichier inconnu refusé | N3 | réussi |

## Limites relevées

- Ces tests vérifient l'**exception** levée par le service, pas le **code HTTP** renvoyé (409, 422, 503). Les codes HTTP sont vérifiés à part, sur le service en marche, par `contract_smoke.py` (A05, S02, S03).
- **Scénario 7** : le service fait passer le dossier en **A_VERIFIER**, ce que prévoit RG1 dans l'analyse des besoins (§4 : « l'état reste "à vérifier" »). Le cahier de conception (§10) parle d'un état « inchangé ». **À harmoniser dans le document final.**
- La panne de Paiements est simulée par Mockito. L'arrêt réel du conteneur Paiements (R01 avec `docker compose stop`) reste à faire une fois le service de M3 intégré.
