# Plan de tests — Membre 2

| N° | Test | Niveau | Données | Résultat attendu | Preuve à conserver |
|---|---|---|---|---|---|
| M2-01 | Création de profil | API | Étudiant nouveau | 201 + matricule | Capture Postman |
| M2-02 | Deuxième création profil | API | Même userId | 409 | Réponse HTTP |
| M2-03 | Dépôt PDF autorisé | API | PDF <= 5 Mo | 201 + metadata | Capture et fichier volume |
| M2-04 | Dépôt format refusé | API | DOCX | 400 | Réponse HTTP |
| M2-05 | Dépôt > 5 Mo | API | Fichier > 5 Mo | 413 | Réponse HTTP |
| M2-06 | Vérifier une pièce sans motif NON_CONFORME | Métier | reason vide | 422 | Réponse HTTP |
| M2-07 | Étudiant A lit profil B | Sécurité | Deux UUID différents | 403 | Capture Postman |
| M2-08 | Résumé dossier incomplet | API | 2 pièces conformes seulement | allDocsCompliant=false | JSON résumé |
| M2-09 | Dossier complet | API | 4 types conformes | allDocsCompliant=true | JSON résumé |
| M2-10 | Soumettre une demande complète | Intégration | Dossier complet + formation active | 201, SOUMIS | Réponse et historique |
| M2-11 | Soumettre dossier incomplet | Intégration | Pièces manquantes | 201, INCOMPLET | Réponse et notification simulée |
| M2-12 | Deuxième demande active | API | Même étudiant + année | 409 | Réponse HTTP |
| M2-13 | Valider dossier incomplet | Métier | INCOMPLET | 422 | Réponse HTTP |
| M2-14 | Valider sans paiement confirmé | Intégration | Paiement EN_ATTENTE | 409 | Réponse HTTP |
| M2-15 | Valider avec paiement confirmé | Intégration | Paiement CONFIRME | VALIDE | Réponse et history |
| M2-16 | Agent décide deux fois | API | Demande VALIDE | 409 | Réponse HTTP |
| M2-17 | Paiements indisponible | Résilience | Mode DOWN/SLOW | 503 + A_VERIFIER | Capture et history |
| M2-18 | Rejouer validation après reprise | Résilience | Mode CONFIRME | VALIDE | Réponse HTTP |
| M2-19 | Rejet après paiement confirmé | Intégration | Paiement CONFIRME + motif | REJETE, paymentRef conservé, alerte financière | History/log |
| M2-20 | Notification indisponible | Résilience | WireMock arrêté | opération métier non bloquée | Log correlationId |

Les tests doivent être exécutés au fil du développement et les preuves ajoutées au rapport de groupe chaque semaine à partir de la semaine 3.
