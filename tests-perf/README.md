# Tests de performance (cahier §12.2, P01 ; exigence N5)

**P01** : 500 étudiants connectés consultent leur espace à travers la Gateway. Critère N5 : 95 % des consultations en moins de 2 s, aucune erreur serveur (5xx).

| Fichier | Rôle |
|---|---|
| [`p01-consultation.js`](p01-consultation.js) | Scénario k6 : préparation de 500 vrais comptes (jeton RS256, profil, demande d'inscription), puis 1 min de montée, 3 min à 500 utilisateurs, 30 s de descente. Une itération = ce qu'affiche le tableau de bord (compte, profil, demandes), puis 1 à 3 s de lecture |
| [`run-p01.ps1`](run-p01.ps1) | Lance k6 dans un conteneur, sur le réseau Docker de la pile ; rien à installer |
| `results/` (non commité) | `p01-resultats.md` (tableau) et `p01-summary.json` (toutes les mesures) |

## Lancer

```powershell
.\infra\integration\start.ps1          # pile complète : Gateway, Authentification, Étudiants, Inscriptions
.\tests-perf\run-p01.ps1               # environ 6 minutes
.\tests-perf\run-p01.ps1 -Users 50 -Hold 30s   # essai rapide
```

Si la pile a été lancée avec d'autres ports (`$env:GATEWAY_PORT='8090'`…), garder ces variables dans la même session : le script redémarre la Gateway.

**Limite de connexion pendant le test.** Les 500 comptes sont créés depuis une seule adresse, celle du conteneur k6. La limite « 10 connexions par minute et par adresse » de la Gateway les bloquerait. Le script la relève pendant le test, puis la remet à 10. La limite par utilisateur (20 requêtes/s) reste active pendant toute la mesure.

## Dernier résultat

[`docs/tests/p01-resultats.md`](../docs/tests/p01-resultats.md) (07/12/2026) : p95 de **229 ms** pour un seuil de 2 s, aucune erreur 5xx, 0 % d'échec sur 163 452 consultations. **RÉUSSI.**

Conditions : un seul PC portable fait tourner à la fois k6, la Gateway, les services et PostgreSQL (Docker Desktop). Les temps mesurés comprennent donc la charge de k6 lui-même. Les résultats (M3) ne sont pas encore livrés : la consultation porte sur le compte, le profil et les demandes. Ajouter `GET /api/results/my` au scénario dès que le service Résultats est en place.
