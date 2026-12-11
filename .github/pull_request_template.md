## Objet

<!-- Une phrase : ce que change cette PR et pourquoi. Citer l'exigence (F…, N…, RG…) ou l'anomalie (ANO-xxx). -->

## Lot et relecture

- Lot : M1 / M2 / M3 / M4
- Relecteur (binôme, cahier §14) :

## Vérifications

- [ ] La CI est verte (services, contrat d'API, interface, images Docker : `.github/workflows/ci.yml`)
- [ ] Tests ajoutés ou mis à jour ; identifiant du catalogue §12.2 cité (U…, A…, S…, I…, R…)
- [ ] Contrat `docs/api/openapi.yaml` à jour si une route ou un champ change
- [ ] Aucun secret commité (`.env`, clés, mots de passe)
- [ ] Pour une correction `fix/*` : fiche ANO-xxx citée et test de régression ajouté

## Preuve

<!-- Capture, sortie de test ou commande à rejouer. -->
