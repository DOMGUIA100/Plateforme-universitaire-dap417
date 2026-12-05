# DAP 417 — Implémentation du Membre 2

Ce dépôt contient deux applications Spring Boot autonomes :

- `student-service` (port **8082**, schéma `schema_students`) : profils, pièces justificatives, conformité, contrôle d'accès et audit.
- `enrollment-service` (port **8083**, schéma `schema_enrollments`) : formations, soumission, workflow d'inscription, décisions, historique et orchestration des appels inter-services.

Le dépôt correspond au périmètre Membre 2 décrit dans les PDF DAP417. Il inclut aussi un environnement local de démonstration : PostgreSQL, WireMock (simulation de Paiements et Notifications) et un mode d'authentification par en-têtes réservé au profil `demo`.

> **Sécurité :** le profil `demo` et les mots de passe de `.env.example` sont réservés à l'apprentissage sur ton ordinateur. En intégration d'équipe, désactive `demo`, utilise le JWT émis par `auth-service` et les secrets partagés de l'équipe.

## 1. Prérequis Windows

Méthode la plus simple : installer Docker Desktop avec le moteur Linux/WSL2. Le build Java se fait dans les conteneurs Maven : tu n'as donc pas besoin d'installer Maven pour lancer la démonstration.

Pour modifier le code dans un IDE ou lancer les tests directement sur Windows, installe aussi :
- JDK 21 (Temurin ou Oracle JDK) ;
- Apache Maven 3.9 ou ultérieur ;
- Visual Studio Code avec « Extension Pack for Java » ou IntelliJ IDEA ;
- Git (facultatif mais recommandé).

Vérifie dans PowerShell :

```powershell
java -version
docker --version
docker compose version
mvn -version   # seulement si Maven est installé localement
```

## 2. Démarrage sur ton ordinateur (Docker)

1. Décompresse le ZIP dans un dossier simple, par exemple `C:\DAP417\dap417-membre2`.
2. Ouvre ce dossier dans l'Explorateur Windows.
3. Copie `.env.example` vers `.env` :

```powershell
Copy-Item .env.example .env
```

4. Ouvre Docker Desktop et attends que le moteur soit démarré.
5. Dans PowerShell, place-toi à la racine du projet :

```powershell
cd C:\DAP417\dap417-membre2
docker compose up --build -d
```

La première compilation télécharge les dépendances Maven et les images Docker ; elle peut prendre du temps selon ta connexion.

6. Vérifie les conteneurs :

```powershell
docker compose ps
docker compose logs -f student-service
docker compose logs -f enrollment-service
```

7. Ouvre les contrôles de santé :
- http://localhost:8082/actuator/health
- http://localhost:8083/actuator/health
- http://localhost:8089/__admin/mappings (WireMock, simulateur local)

Les deux services doivent répondre avec `{"status":"UP"}`.

## 3. Comprendre le mode de démonstration

Dans `docker-compose.yml`, les services démarrent avec `SPRING_PROFILES_ACTIVE=demo`. Pour les appels HTTP, ajoute ces en-têtes :

```text
X-Demo-User-Id: 00000000-0000-4000-8000-000000000001
X-Demo-Role: ROLE_STUDENT
X-Demo-Email: etudiant.demo@univ.test
```

Pour simuler un agent, conserve le même format d'identifiant et utilise :

```text
X-Demo-User-Id: 00000000-0000-4000-8000-000000000002
X-Demo-Role: ROLE_INSCRIPTION_AGENT
```

Ces en-têtes ne sont acceptés que lorsque le profil `demo` est actif. En intégration finale, l'identité doit venir du JWT signé par `auth-service`.

## 4. Démonstration guidée (Postman ou Thunder Client)

Base URL étudiant : `http://localhost:8082`

**Étape A — créer le profil**

`POST /api/students/profile` avec l'en-tête étudiant et le JSON :

```json
{
  "firstName": "Amina",
  "lastName": "MANGA",
  "birthDate": "2004-05-14",
  "phone": "+237 6 70 00 00 00",
  "address": "Douala, Cameroun"
}
```

La réponse `201 Created` contient `id`, `userId` et le `matricule` généré. Le profil est lié au `userId` du JWT/en-tête, jamais à un `userId` fourni librement par le navigateur.

**Étape B — déposer les pièces**

`POST /api/students/me/documents`, en `multipart/form-data` :
- `docType` : `CNI`, `BACCALAUREAT`, `RELEVE_NOTES` ou `PHOTO` ;
- `file` : sélectionner un PDF, JPEG ou PNG de 5 Mo maximum.

Dépose les quatre types requis. Le service vérifie le MIME déclaré et la signature binaire du fichier, crée un nom UUID et stocke le fichier dans le volume Docker ; il ne stocke pas le binaire dans PostgreSQL.

**Étape C — vérifier les pièces comme agent**

Pour chaque pièce, copie son `id` depuis la réponse du dépôt puis appelle :

`PATCH http://localhost:8082/api/students/documents/{documentId}/review`

En-tête `X-Demo-Role: ROLE_INSCRIPTION_AGENT`, corps :

```json
{"status":"CONFORME"}
```

Pour tester un rejet :

```json
{"status":"NON_CONFORME","reason":"La copie est illisible."}
```

Le rejet est refusé sans motif. La décision est enregistrée dans `audit_logs`. Si le paiement est déjà confirmé, le service appelle aussi l'endpoint interne de `payment-service` pour lever l'alerte financière, puis tente de notifier l'agent financier. Le remboursement reste hors périmètre.

**Étape D — vérifier le résumé du dossier**

`GET http://localhost:8082/api/students/internal/00000000-0000-4000-8000-000000000001/dossier-summary`

Ajouter `X-Internal-Service-Token: dev-internal-token-change-me-32chars`.

Le résultat doit indiquer `allDocsCompliant: true` lorsque les quatre dernières versions des documents requis sont conformes.

**Étape E — choisir une formation**

`GET http://localhost:8083/api/formations` (endpoint public de consultation)

Une formation de démonstration `INFO-L3` est seedée par Flyway. Son identifiant est `11111111-1111-4111-8111-111111111111`.

**Étape F — soumettre l'inscription**

`POST http://localhost:8083/api/enrollments` avec l'en-tête étudiant et :

```json
{
  "formationId": "11111111-1111-4111-8111-111111111111",
  "academicYear": "2026-2027",
  "type": "INSCRIPTION"
}
```

- dossier complet : `SOUMIS` ;
- pièces manquantes/non conformes : `INCOMPLET` ;
- deuxième demande active pour la même année : `409 Conflict` (RG6).

Conserve l'`id` de la demande dans la réponse.

**Étape G — prise en charge et décision**

Avec le rôle agent :

1. `PATCH /api/enrollments/{id}/take` fait passer `SOUMIS` à `EN_COURS_VERIFICATION`.
2. `PATCH /api/enrollments/{id}/decide` avec `{"decision":"VALIDER"}` interroge le faux service Paiements. Si le paiement est `CONFIRME`, l'inscription passe à `VALIDE`.
3. Pour rejeter : `{"decision":"REJETER","reason":"Pièce justificative falsifiée."}`. Un motif est obligatoire.

Une demande `VALIDE` ou `REJETE` est finale : toute deuxième décision reçoit `409`.

**Étape H — consulter ses demandes**

`GET http://localhost:8083/api/enrollments/my?page=0&size=20` avec le rôle étudiant.

Tenter d'ouvrir l'ID d'une demande appartenant à un autre utilisateur doit produire `403 Forbidden`.

## 5. Simuler les scénarios d'échec

Le faux service Paiements est WireMock sur le port 8089. Le mode est réglé dans `.env` puis le conteneur `enrollment-service` doit être recréé.

```powershell
# Simuler paiement non confirmé
(Get-Content .env) -replace 'DEMO_PAYMENT_MODE=.*','DEMO_PAYMENT_MODE=EN_ATTENTE' | Set-Content .env
docker compose up -d --force-recreate enrollment-service

# Simuler paiement indisponible (attendu : HTTP 503 et statut A_VERIFIER)
(Get-Content .env) -replace 'DEMO_PAYMENT_MODE=.*','DEMO_PAYMENT_MODE=DOWN' | Set-Content .env
docker compose up -d --force-recreate enrollment-service

# Simuler un délai supérieur à 3 secondes (attendu : HTTP 503 et A_VERIFIER)
(Get-Content .env) -replace 'DEMO_PAYMENT_MODE=.*','DEMO_PAYMENT_MODE=SLOW' | Set-Content .env
docker compose up -d --force-recreate enrollment-service

# Rétablir un paiement confirmé
(Get-Content .env) -replace 'DEMO_PAYMENT_MODE=.*','DEMO_PAYMENT_MODE=CONFIRME' | Set-Content .env
docker compose up -d --force-recreate enrollment-service
```

Après une panne, rejoue la décision `VALIDER` lorsque le mode repasse à `CONFIRME` : `A_VERIFIER` est un état de conservation, pas une validation ni une annulation.

## 6. Lancer les tests Maven depuis Windows

Après installation du JDK 21 et de Maven :

```powershell
mvn test
mvn -pl backend/student-service test
mvn -pl backend/enrollment-service test
```

Les tests unitaires vérifient notamment les documents obligatoires et la machine à états. Les tests d'intégration bout-en-bout doivent être complétés par l'équipe avec Testcontainers/WireMock lors de l'intégration aux services Paiements et Notifications définitifs.

## 7. Arrêter et nettoyer

```powershell
docker compose down       # arrête les conteneurs, conserve les données

docker compose down -v    # supprime aussi les volumes : perte des données locales de démonstration
```

## 8. Intégration avec le dépôt commun de l'équipe

Copie les deux dossiers `backend/student-service` et `backend/enrollment-service` dans le monorepo commun, sans écraser les autres membres. Les points d'intégration à confirmer ensemble :

- même type et même format de `userId` dans `auth-service` (ce projet utilise UUID) ;
- même clé JWT, algorithme HS256 et claims `sub`, `role`/`roles`, `email` ;
- même `X-Internal-Service-Token` ;
- `payment-service` expose `GET /api/payments/internal/by-enrollment/{enrollmentId}` avec `{ "paymentRef": "...", "status": "CONFIRME" }` ;
- `notification-service` accepte `POST /api/notifications` avec les champs `recipientUserId`, `recipientEmail`, `sourceService`, `eventType`, `title`, `message`, `channel` ;
- Membre 1 fusionne ses migrations et ses scripts d'initialisation PostgreSQL au lieu d'utiliser le script local de ce ZIP.

Les fichiers SQL Flyway créent leurs tables dans le schéma configuré par le service. Les deux schémas ne possèdent aucune clé étrangère entre eux : la communication passe par UUID et API REST.

**Limite de validation dans cet environnement :** les fichiers source et les configurations sont fournis, mais le build Maven et le démarrage Docker doivent être exécutés sur ton PC (ce poste de génération ne dispose ni de Maven ni du moteur Docker). Le premier `docker compose up --build` compilera les deux services dans les images Maven.
