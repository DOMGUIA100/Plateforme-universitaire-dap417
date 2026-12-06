-- DAP 417 : isolation SQL des 6 services (cahier §4 et §13.3).
--
-- Une seule base (university_db), 6 schémas, 6 utilisateurs SQL.
-- Chaque utilisateur est propriétaire de son schéma et n'a aucun droit sur les autres :
-- un service ne peut ni lire ni modifier les tables d'un autre service.
-- Aucune clé étrangère entre services : les liens passent par des identifiants UUID.
--
-- Exécuté une seule fois par l'image postgres:16, au premier démarrage d'un volume vide
-- (/docker-entrypoint-initdb.d). Les mots de passe viennent des variables d'environnement
-- du conteneur, lues avec \getenv (psql 15 et plus) : aucun secret n'est écrit dans ce fichier.
--
-- Noms repris du code de M2 (schema_students/student_user, schema_enrollments/enrollment_user)
-- pour que ses services fonctionnent sans modification.

\set ON_ERROR_STOP on

\getenv auth_pass         AUTH_DB_PASS
\getenv student_pass      STUDENT_DB_PASS
\getenv enrollment_pass   ENROLLMENT_DB_PASS
\getenv payment_pass      PAYMENT_DB_PASS
\getenv result_pass       RESULT_DB_PASS
\getenv notification_pass NOTIFICATION_DB_PASS

-- Personne d'autre que le propriétaire ne crée d'objet dans le schéma public.
REVOKE ALL ON SCHEMA public FROM PUBLIC;
-- La base n'est accessible qu'aux 6 utilisateurs des services (et à l'administrateur postgres).
REVOKE ALL ON DATABASE university_db FROM PUBLIC;

CREATE USER auth_user         WITH PASSWORD :'auth_pass';
CREATE USER student_user      WITH PASSWORD :'student_pass';
CREATE USER enrollment_user   WITH PASSWORD :'enrollment_pass';
CREATE USER payment_user      WITH PASSWORD :'payment_pass';
CREATE USER result_user       WITH PASSWORD :'result_pass';
CREATE USER notification_user WITH PASSWORD :'notification_pass';

GRANT CONNECT ON DATABASE university_db
  TO auth_user, student_user, enrollment_user, payment_user, result_user, notification_user;

-- Un schéma par service, possédé par son utilisateur (Flyway y crée ses tables).
CREATE SCHEMA schema_auth          AUTHORIZATION auth_user;
CREATE SCHEMA schema_students      AUTHORIZATION student_user;
CREATE SCHEMA schema_enrollments   AUTHORIZATION enrollment_user;
CREATE SCHEMA schema_payments      AUTHORIZATION payment_user;
CREATE SCHEMA schema_results       AUTHORIZATION result_user;
CREATE SCHEMA schema_notifications AUTHORIZATION notification_user;

-- Chaque utilisateur ne voit par défaut que son propre schéma.
ALTER ROLE auth_user         SET search_path = schema_auth;
ALTER ROLE student_user      SET search_path = schema_students;
ALTER ROLE enrollment_user   SET search_path = schema_enrollments;
ALTER ROLE payment_user      SET search_path = schema_payments;
ALTER ROLE result_user       SET search_path = schema_results;
ALTER ROLE notification_user SET search_path = schema_notifications;
