# Conception générale — lot Membre 2

## Objectif

Le lot M2 fournit le référentiel des étudiants (profil, pièces et audit) et le workflow des inscriptions. Il ne possède ni les comptes/mots de passe, ni le traitement des paiements, ni le moteur de notifications : il consomme leurs contrats.

## Acteurs

- Étudiant (`STUDENT`) : crée son profil, dépose ses quatre pièces, soumet une inscription/réinscription et suit l'état de son dossier.
- Agent des inscriptions (`INSCRIPTION_AGENT`) : recherche les demandes, vérifie les pièces, prend un dossier en charge et valide ou rejette avec motif.
- Administrateur (`ADMIN`) : peut consulter les ressources conformément aux autorisations du service.
- Services externes : Authentification émet les JWT ; Paiements confirme le paiement ; Notifications reçoit les évènements.

## Données possédées

### `schema_students`

- `students`: `id`, `user_id` unique, `matricule` unique, identité et coordonnées.
- `student_documents`: type de pièce, nom original, MIME, taille, chemin du volume, statut de conformité, motif et vérificateur.
- `audit_logs`: acteur, action, ressource, détails, `correlation_id`, date.

Les fichiers PDF/JPEG/PNG de 5 Mo maximum sont dans un volume local, pas dans PostgreSQL. Les noms de stockage sont des UUID et le chemin est contrôlé avant lecture.

### `schema_enrollments`

- `formations`: code, titre, année, frais, disponibilité.
- `enrollments`: étudiant, matricule, formation, année, type, état, référence de paiement, décision.
- `enrollment_history`: chaque transition, acteur, commentaire, corrélation et date.
- `payment_alert_outbox`: signalement financier différé lorsque le rejet est enregistré mais que Paiements ne peut être joint.

## Machine à états

`SOUMIS -> EN_COURS_VERIFICATION -> VALIDE | REJETE`

Une pièce déposée reste `EN_ATTENTE` jusqu'à sa vérification par l'agent. À la soumission, la demande est `SOUMIS` si les 4 pièces obligatoires sont déposées et qu'aucune n'est refusée ; si une pièce est absente ou `NON_CONFORME`, elle est `INCOMPLET`. La validation exige en plus que les 4 pièces soient vérifiées `CONFORME` (RG2) : sinon l'API répond `422` sans changer l'état, et la demande passe `INCOMPLET` si une pièce est refusée. Après dépôt des pièces manquantes, l'étudiant soumet à nouveau le dossier : il revient à `SOUMIS`, puis l'agent le reprend en charge (diagramme : [`docs/schemas/inscription-etats.mmd`](../schemas/inscription-etats.mmd)). `VALIDE` et `REJETE` sont finaux.

RG1 : `VALIDE` n'est possible qu'avec un paiement `CONFIRME`. Si Paiements ne répond pas sous 1 seconde (avant le délai de 3 s de la Gateway), l'API répond `503` et laisse le dossier dans son état courant. RG2 : `INCOMPLET` ne peut pas être validé (`422`). RG3 : contrôle de propriété dans chaque service (`403`). RG5 : historique et audit incluent l'acteur et la corrélation. RG6 : index unique partiel `(student_user_id, academic_year)` pour empêcher une deuxième demande active (`409`). RG7 : notification après chaque changement d'état, après commit.

## Flux principal

1. Le navigateur appelle la Gateway avec le JWT.
2. Inscriptions vérifie l'année/absence de doublon.
3. Inscriptions appelle Étudiants par REST avec timeout 3 s ([`docs/schemas/inscription-sequence.mmd`](../schemas/inscription-sequence.mmd)).
4. Le dossier est créé `SOUMIS` ou `INCOMPLET`.
5. L'agent prend en charge le dossier : `EN_COURS_VERIFICATION`.
6. Pour valider, Inscriptions recontrôle la conformité puis appelle Paiements ; seule la réponse `CONFIRME` mène à `VALIDE`.
7. Les notifications sont envoyées après commit ; elles ne bloquent pas la transaction métier.

## Choix de conception

- Un service possède son schéma et son utilisateur SQL ; aucune clé étrangère entre schémas.
- Les liens inter-services utilisent des identifiants fonctionnels (UUID `userId`, `enrollmentId`, `paymentRef`).
- Les appels de décision restent synchrones car leur résultat conditionne la décision ; les notifications sont best-effort après commit.
- Les endpoints publics canoniques sont `/api/students` et `/api/enrollments`; les appels internes utilisent `/api/students/internal`, `/api/payments/internal` et `/api/notifications/internal`.
- Les formats d'erreur utilisent `ProblemDetail` ; les dates techniques sont `Instant` / `TIMESTAMPTZ`; les pages utilisent un DTO stable.

## Périmètre non réalisé

Aucun paiement réel, remboursement automatique, stockage MinIO, broker, révocation immédiate JWT ou orchestration Kubernetes n'est ajouté au lot M2.
