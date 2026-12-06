# Pile d'intégration (lot M4)

Fait tourner le front avec **les vrais services déjà livrés** et le **serveur simulé (Prism)** pour les autres, avec de vrais JWT. Quand un membre livre un service, on bascule ses routes de Prism vers le service réel, sans attendre que tout soit prêt.

| Routes | Servies par | État au 06/12/2026 |
|---|---|---|
| `/api/students/**` | Service Étudiants (M2), port 8082 | réel |
| `/api/formations`, `/api/enrollments/**` | Service Inscriptions (M2), port 8083 | réel |
| `/api/auth/**`, `/api/payments/**`, `/api/results/**`, `/api/notifications/**`, `/api/admin/**` | Prism, port 4010 | simulé (M1 et M3 pas encore livrés) |

Pour les appels entre services, M2 utilise le WireMock de sa branche, qui simule Paiements et Notifications (port 8089).

## Lancer

Prérequis : Docker Desktop démarré.

```powershell
.\infra\integration\start.ps1                 # 1. services M2 + Postgres (dernière version de la branche membre-2)
cd docs/api ; npm run mock                     # 2. Prism, dans un autre terminal
cd frontend/front-App ; npm run start:integration   # 3. le front, http://localhost:4200
```

Arrêter : `.\infra\integration\start.ps1 -Down`. Repartir d'une base vide : `-Down -Purge`.

Le script récupère la branche `membre-2` dans `.integration/membre-2`, une copie de travail git ignorée par le dépôt, puis lance son `docker-compose.yml` avec la surcharge [`compose.integration.yml`](compose.integration.yml). Cette surcharge passe les services en **mode JWT** : ils sont alors utilisés comme derrière la Gateway, et non en mode démo par en-têtes.

## Authentification

La connexion de démonstration (`/connexion`) produit un **vrai JWT HS256** avec les claims du contrat (`sub`, `email`, `role`). Il est signé avec la clé de développement, valeur par défaut de `JWT_SECRET` dans les services (`core/auth/dev-jwt.ts`). Les services réels l'acceptent comme ils accepteront celui de M1. Prism, lui, se contente de vérifier qu'un jeton est présent.

## Vérifier la conformité au contrat

```powershell
python docs/api/scripts/contract_smoke.py --report docs/tests/conformite-contrat-M2.md
```

Le script joue un parcours réel (profil, demande, règles RG1 et RG6, droits, erreurs). Pour chaque appel, il contrôle :
- le **code HTTP** et la **règle métier** (le comportement) ;
- le **corps** de la réponse, comparé au schéma du contrat (le format) ;
- les **champs absents du contrat**, que le front ne verrait pas.

Avec la Gateway (M1), ajouter `--gateway http://localhost:8080` pour tester le chemin complet.

Dernier résultat : [`docs/tests/conformite-contrat-M2.md`](../../docs/tests/conformite-contrat-M2.md). Les écarts sont reportés dans [`docs/api/CONVENTIONS.md`](../../docs/api/CONVENTIONS.md) §8.

## Ajouter un service livré

1. Dans `frontend/front-App/proxy.integration.json`, ajouter son préfixe **avant** la ligne `/api`, avec son port.
2. Lancer le service, par exemple en complétant `start.ps1` avec la branche du membre.
3. Étendre `scenario()` dans `contract_smoke.py` avec ses routes, puis relancer le contrôle.
4. Quand la Gateway est prête : `npm run start:gateway`. Toutes les routes passent alors par le port 8080.
