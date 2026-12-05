# Guide pas à pas — réaliser les tâches du membre 2 sur Windows

Ce guide s'appuie sur les deux PDF DAP417 et sur le code présent dans ce dépôt.

## A. Ce que tu vas construire

Tu vas exécuter deux applications Spring Boot séparées :

| Application | Port | Responsabilité |
|---|---:|---|
| `student-service` | 8082 | Profil, dépôt/téléchargement des pièces, vérification, audit |
| `enrollment-service` | 8083 | Formations, demandes, workflow, décisions, historique |

PostgreSQL 16 conserve les données dans `schema_students` et `schema_enrollments`. WireMock joue le rôle provisoire des services Paiements et Notifications pour que tu puisses essayer ton code avant que les membres 1 et 3 aient terminé leurs services.

## B. Préparer l'ordinateur

1. Installe Docker Desktop pour Windows et active le moteur WSL 2 lorsqu'il le propose.
2. Ouvre Docker Desktop et attends l'état « Engine running ».
3. Installe Postman (pour envoyer les requêtes HTTP) et un éditeur comme Visual Studio Code.
4. Le JDK 21 et Maven sont utiles pour compiler directement sur Windows. Ils ne sont pas nécessaires pour le démarrage proposé par Docker, car les Dockerfiles utilisent une image Maven + Java 21.
5. Ouvre PowerShell et vérifie :

```powershell
docker --version
docker compose version
java -version
```

Les deux premières commandes sont obligatoires pour la méthode Docker. Java est nécessaire seulement si tu souhaites lancer Maven localement.

## C. Décompresser et démarrer le projet

1. Décompresse `dap417-membre2.zip` dans `C:\DAP417\dap417-membre2`.
2. Dans l'Explorateur Windows, ouvre ce dossier.
3. Clique dans la barre d'adresse, tape `powershell`, puis Entrée. Une console s'ouvre directement dans le dossier.
4. Copie la configuration d'exemple :

```powershell
Copy-Item .env.example .env
```

5. Ouvre `.env` avec le Bloc-notes. Pour la démonstration, garde les valeurs locales fournies. Le champ `DEMO_PAYMENT_MODE` doit être `CONFIRME` au début.
6. Vérifie que Docker Desktop est démarré puis exécute :

```powershell
docker compose config
docker compose up --build -d
docker compose ps
```

La première compilation récupère les images et dépendances Maven ; elle nécessite Internet. Les services peuvent mettre une minute ou davantage à démarrer selon le PC.

7. Consulte les journaux en cas de problème :

```powershell
docker compose logs -f postgres
docker compose logs -f student-service
docker compose logs -f enrollment-service
```

8. Dans le navigateur, vérifie ces adresses :

- `http://localhost:8082/actuator/health`
- `http://localhost:8083/actuator/health`
- `http://localhost:8089/__admin/mappings`

Les deux premières doivent répondre `{"status":"UP"}`. La troisième affiche les routes WireMock.

## D. Importer les requêtes Postman

1. Ouvre Postman.
2. Clique sur **Import**.
3. Sélectionne `postman/DAP417-Membre2.postman_collection.json` dans le dossier décompressé.
4. Ouvre la collection **DAP417 - Tests Membre 2**.
5. Dans ses variables, garde les valeurs `studentId`, `agentId`, `formationId` et `internalToken` fournies pour la démo locale.

Le projet a un profil `demo` local. Pour les requêtes authentifiées, Postman envoie les en-têtes `X-Demo-User-Id` et `X-Demo-Role`. Ces en-têtes simulent l'identité le temps de l'apprentissage ; ils ne remplacent pas le JWT et ne doivent jamais être utilisés en production.

## E. Parcours 1 — créer le profil d'un étudiant

1. Dans Postman, lance **1 - Créer profil étudiant**.
2. La requête est `POST http://localhost:8082/api/students/profile`.
3. Le corps JSON contient le prénom, le nom, la date de naissance, le téléphone et l'adresse.
4. Résultat attendu : HTTP `201 Created` avec un `id`, `userId` et un `matricule` du type `ETU-2026-XXXXXXXX`.
5. Le profil est créé pour l'utilisateur issu de l'identité authentifiée. Le client ne choisit pas arbitrairement le propriétaire du profil.

## F. Parcours 2 — déposer les pièces justificatives

Les quatre types requis par cette implémentation sont `CNI`, `BACCALAUREAT`, `RELEVE_NOTES` et `PHOTO`.

Pour chacun des quatre appels **Déposer la pièce — ...** dans Postman :

1. Ouvre l'appel correspondant, par exemple **Déposer la pièce — CNI**.
2. Va dans **Body**, choisis **form-data**.
3. Sur la ligne `docType`, conserve la valeur du type de pièce indiqué.
4. Sur la ligne `file`, choisis **File** dans la liste à droite de la clé, puis clique dans la valeur pour sélectionner un fichier présent sur ton ordinateur.
5. Sélectionne un fichier de test PDF, JPG/JPEG ou PNG de 5 Mo maximum.
6. Clique sur **Send**.
7. Résultat attendu : HTTP `201 Created`, avec l'identifiant du document et le statut `EN_ATTENTE`.

Le serveur vérifie le type MIME et la signature binaire du fichier, limite sa taille à 5 Mo, lui attribue un nom UUID et le stocke dans le volume local Docker. La base PostgreSQL conserve les métadonnées, pas le contenu du fichier. N'utilise pas de vrais documents d'identité pour la démonstration : prends des fichiers de test.

## G. Parcours 3 — vérifier les pièces comme agent

1. Copie l'`id` du document dans la réponse du dépôt.
2. Dans les variables de la collection Postman, renseigne `documentId` avec cet identifiant.
3. Ouvre **Vérifier une pièce (Agent)**.
4. Pour accepter le document, garde le JSON :

```json
{"status":"CONFORME"}
```

5. Pour simuler un rejet, essaie :

```json
{"status":"NON_CONFORME","reason":"La copie est illisible."}
```

6. Clique sur **Send** avec l'utilisateur `agentId` et le rôle `ROLE_INSCRIPTION_AGENT` déjà préparés dans la requête.
7. Répète l'opération pour chacun des quatre documents.

Un document non conforme doit obligatoirement porter un motif. Les décisions sont ajoutées à `audit_logs` avec l'acteur et le `correlationId`.

8. Lance **Vérifier le résumé du dossier (interne)**. Lorsque les quatre documents les plus récents sont conformes, `allDocsCompliant` doit être `true` et `missingDocs` doit être vide.

## H. Parcours 4 — soumettre une inscription

1. Lance **3 - Lister formations**. Une formation `INFO-L3` est fournie pour la démo.
2. Son identifiant est `11111111-1111-4111-8111-111111111111`.
3. Ouvre **4 - Soumettre inscription** et envoie le JSON suivant :

```json
{
  "formationId": "11111111-1111-4111-8111-111111111111",
  "academicYear": "2026-2027",
  "type": "INSCRIPTION"
}
```

4. Résultat attendu avec dossier complet : HTTP `201`, statut `SOUMIS`.
5. Si des pièces sont absentes ou non conformes : la demande est créée avec le statut `INCOMPLET`.
6. Copie l'`id` retourné dans la variable `enrollmentId` de Postman.
7. Soumets une deuxième demande pour le même étudiant et la même année : le serveur doit répondre `409 Conflict` (RG6).

## I. Parcours 5 — décision de l'agent

1. Ouvre **5 - Prendre en charge (Agent)** : le statut passe de `SOUMIS` à `EN_COURS_VERIFICATION`.
2. Ouvre **6 - Valider (Agent)**. Le simulateur de Paiements répond `CONFIRME` par défaut.
3. Résultat attendu : HTTP `200`, statut `VALIDE` et une entrée dans `enrollment_history`.
4. Relance la même décision : HTTP `409 Conflict`, car `VALIDE` est un état final.
5. Pour tester un rejet, utilise une nouvelle inscription (un autre étudiant ou une autre année académique) et le corps `{"decision":"REJETER","reason":"Dossier non recevable."}`. Le motif est obligatoire.

## J. Simuler une panne de Paiements (RG1)

1. Ouvre le fichier `.env` avec le Bloc-notes.
2. Remplace `DEMO_PAYMENT_MODE=CONFIRME` par `DEMO_PAYMENT_MODE=DOWN` puis enregistre.
3. Dans PowerShell, exécute :

```powershell
docker compose up -d --force-recreate enrollment-service
```

4. Sur une demande qui n'est pas déjà dans un état final, relance la décision **Valider**.
5. Résultat attendu : HTTP `503 Service Unavailable`, statut sauvegardé `A_VERIFIER` et trace d'historique. Le dossier n'est ni validé ni annulé.
6. Remets `DEMO_PAYMENT_MODE=CONFIRME`, recrée `enrollment-service`, puis relance la décision sur la même demande `A_VERIFIER`. Résultat attendu : `VALIDE`.

Pour essayer les autres cas, mets `DEMO_PAYMENT_MODE=EN_ATTENTE` (attendu : `409`) ou `DEMO_PAYMENT_MODE=SLOW` (réponse après dépassement du timeout de 3 secondes, attendu : `503`).

Important : pour retester un scénario, utilise une demande non finale. Une demande `VALIDE` ou `REJETE` ne peut pas être réouverte.

## K. Vérifier le contrôle d'accès (RG3)

1. Dans les variables Postman, remplace temporairement `studentId` par un autre UUID, par exemple `00000000-0000-4000-8000-000000000003`.
2. Appelle `GET http://localhost:8082/api/students/{userId}/documents` avec ce nouvel utilisateur étudiant.
3. Si tu demandes les données d'un autre utilisateur, l'API doit renvoyer `403 Forbidden` et ne doit pas révéler les pièces.
4. Remets ensuite la variable `studentId` initiale.

## L. Lire, modifier et tester le code

Dans Visual Studio Code : **File > Open Folder** et ouvre le dossier `dap417-membre2`.

| Dossier | Ce qu'il contient |
|---|---|
| `backend/student-service/.../controller` | Routes HTTP des étudiants |
| `backend/student-service/.../service` | Logique de profil, stockage et vérification |
| `backend/student-service/.../domain` | Entités et états des pièces |
| `backend/student-service/src/main/resources/db/migration` | Création SQL de `schema_students` |
| `backend/enrollment-service/.../controller` | Routes HTTP des inscriptions |
| `backend/enrollment-service/.../service` | Orchestration et règles RG1/RG2/RG6/RG7 |
| `backend/enrollment-service/.../client` | Clients HTTP Étudiants, Paiements et Notifications |
| `backend/enrollment-service/src/main/resources/db/migration` | Formations, inscriptions et historique |
| `docs/` | Conception, contrats OpenAPI, scénarios de test et diagrammes |

Si Maven est installé sur Windows, depuis la racine du projet :

```powershell
mvn test
mvn -pl backend/student-service test
mvn -pl backend/enrollment-service test
```

Les tests d'intégration avec PostgreSQL Testcontainers nécessitent aussi que Docker fonctionne. Les tests sont des preuves automatisées des règles métier, pas une simple vérification visuelle.

## M. Arrêter les applications

```powershell
docker compose down
```

Pour supprimer aussi les données de la démonstration (profils, fichiers et inscriptions) :

```powershell
docker compose down -v
```

La deuxième commande efface les volumes. Ne l'utilise pas si tu veux conserver tes données.

## N. Préparer l'intégration au dépôt de l'équipe

- Le membre 1 doit créer les utilisateurs SQL `student_user` et `enrollment_user` et leurs schémas dans son script global. Ne fusionne pas le script local de démo tel quel dans son script sans revue.
- La Gateway doit router `/api/students/**` vers le port 8082 et `/api/enrollments/**` ainsi que `/api/formations` vers le port 8083.
- Désactive `SPRING_PROFILES_ACTIVE=demo` et utilise les JWT HS256 signés par `auth-service` avec un `sub` UUID, un rôle (`role` ou `roles`) et la même clé secrète.
- Les URL de Paiements et Notifications et le secret interne doivent correspondre aux contrats définitifs des membres 3 et 1.
- Mets à jour `docs/02-contrats-api-openapi.yaml` dans la même Pull Request que chaque changement d'endpoint ou de DTO.
