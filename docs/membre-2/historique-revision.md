# Correctifs — révision du projet Membre 2

Cette révision applique les corrections demandées dans la revue de décembre 2026.

1. `GET /api/formations` est public dans les profils `demo` et JWT ; le contrôle de rôle a été retiré de `EnrollmentService.formations()`.
2. Les chemins interservices par défaut sont maintenant `/api/students/internal/{userId}/dossier-summary`, `/api/payments/internal/by-enrollment/{enrollmentId}`, `/api/payments/internal/flag-rejected-enrollment` et `/api/notifications/internal`. Les mappings WireMock, les propriétés Spring, Compose, Postman et les documents d'API sont alignés.
3. Le DTO de résumé expose `missingDocs` et `allDocsCompliant`.
4. `PaymentAlertOutboxDispatcher.afterCommit()` ouvre une transaction `REQUIRES_NEW`, afin que l'état `ENVOYEE` de l'outbox soit effectivement validé après l'envoi.
5. `PaymentClient` utilise un timeout de connexion et de lecture de 1 seconde.
6. Tous les `HttpClient.newBuilder()` utilisés par les clients interservices forcent HTTP/1.1 pour WireMock.
7. Les décodeurs JWKS RS256 valident l'émetteur `dap417-auth`.

## Alignement de la Gateway et du frontend

Les écrans du frontend présent utilisent maintenant les routes publiques `/api/students` et `/api/enrollments`. La collection Postman et les contrats OpenAPI utilisent également ces routes.

**Limite de la source fournie :** le ZIP de départ contenait un projet Angular 18.2.14 dans `frontend/`, et non le projet Angular 21 `frontend/front-App` mentionné dans la demande. Les écrans présents ont été alignés sur les routes anglaises, mais leur migration vers le vrai `front-App` Angular 21 nécessite l'archive de ce frontend d'équipe.

## Décisions métier appliquées

- Paiements indisponible pendant la validation : retour `503`, l'inscription reste dans son état courant `EN_COURS_VERIFICATION`; aucune transition vers `A_VERIFIER`.
- Après complétude d'un dossier `INCOMPLET`, la resoumission remet le statut à `SOUMIS`, puis l'agent doit le reprendre.
- Le rejet d'un dossier `INCOMPLET` reste interdit ; le service n'autorise le rejet qu'à partir de `EN_COURS_VERIFICATION`. Ce point reste à confirmer collectivement.

## Vérifications effectuées

- `python docs/api/scripts/contract_smoke.py --scenario m2` : 17/17 opérations OpenAPI et 15/15 contrôles statiques complémentaires.
- La collection Postman a été analysée comme JSON valide.
- Les fichiers WireMock ont été mis à jour avec les routes anglaises.
- Les tests JUnit et le build Docker n'ont pas été exécutés dans l'environnement de préparation : Maven et Docker n'y étaient pas disponibles. Ils doivent être lancés sur le PC Windows ou dans la CI avant la Pull Request.
