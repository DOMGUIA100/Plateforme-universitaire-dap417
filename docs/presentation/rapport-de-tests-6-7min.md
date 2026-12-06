# Soutenance — « Rapport de tests » (6:00 → 7:00)

Message à faire passer (cahier §15.1) : **chaque règle et chaque scénario d'échec est prouvé, et une anomalie a été corrigée puis rejouée.**

À l'écran : [`docs/05-rapport-tests.md`](../05-rapport-tests.md), ouvert sur le tableau, puis la fiche ANO-002 avec ses deux captures.

## Texte (≈ 140 mots, 1 minute)

> « Nos tests sont organisés en quatre niveaux : unitaire, contrat d'API, intégration et acceptation.
>
> Côté interface, 82 tests unitaires et 75 tests de bout en bout Playwright, joués sur ordinateur et sur un téléphone de 360 pixels. Chaque écran passe aussi un audit d'accessibilité automatique, axe-core, au niveau WCAG AA.
>
> Contre les vrais services, un script appelle chaque route avec un vrai jeton et compare la réponse au contrat. Les règles de sécurité sont prouvées : sans jeton, 401 ; le dossier d'un autre étudiant, 403.
>
> Les tests ont trouvé de vraies anomalies. Par exemple, l'ANO-002 : sur téléphone, la page débordait à 429 pixels pendant le chargement des icônes. Nous l'avons corrigée, rejouée, puis relancé toute la suite : 75 sur 75.
>
> Ce qui reste à faire est marqué "À FAIRE" dans le tableau, avec son responsable : rien n'est inscrit sans avoir été exécuté. »

## Si le jury demande…

| Question | Réponse courte | Où le montrer |
|---|---|---|
| « Comment prouvez-vous le scénario 7 côté interface ? » | Le test coupe Paiements (réponse 503) : seule sa carte est en erreur, puis « Réessayer » rétablit les données | Test E2E `student.spec.ts`, capture 03 de `04-maquettes.md` |
| « Vos tests dépendent-ils des autres services ? » | Non : un serveur simulé, généré depuis le contrat OpenAPI, sert de référence, et les pannes sont injectées dans le navigateur | `tests-e2e/README.md` |
| « Comment savez-vous que les services respectent le contrat ? » | `contract_smoke.py` compare chaque réponse réelle au schéma : comportement 16/17, format 4/17. Les écarts sont listés et attribués | `docs/tests/conformite-contrat-M2.md` |
| « L'accessibilité, c'est déclaratif ? » | Non, mesurée : axe-core sur chaque écran, avec trois défauts réels trouvés et corrigés (contraste, noms accessibles, débordement) | ANO-001 à ANO-003 |
