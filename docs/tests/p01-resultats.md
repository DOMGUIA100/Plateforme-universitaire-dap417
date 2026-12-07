# P01 : 500 utilisateurs simultanés consultent leur espace

Exécuté le 07/12/2026 à 10:54 (heure de Douala) avec `tests-perf/p01-consultation.js` (k6), à travers la Gateway.

| Mesure | Résultat | Seuil (N5) |
|---|---|---|
| Utilisateurs simultanés (palier) | 500 pendant 3m | 500 |
| Consultations (requêtes) | 163452 | — |
| Débit moyen (toutes requêtes) | 548 requêtes/s | — |
| Temps de réponse médian | 17 ms | — |
| Temps de réponse p95 | **229 ms** | < 2 000 ms |
| Temps de réponse p99 / max | 544 ms / 2448 ms | — |
| Requêtes en échec | 0.00 % | < 1 % |
| Erreurs serveur (5xx) | 0 | 0 |
| Vérifications réussies | 100.00 % | > 99 % |

**Verdict : RÉUSSI, tous les seuils sont respectés.**
