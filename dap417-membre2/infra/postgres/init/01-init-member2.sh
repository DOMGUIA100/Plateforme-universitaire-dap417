#!/bin/sh
set -eu
: "${STUDENT_DB_PASS:=student_dev_pass}"
: "${ENROLLMENT_DB_PASS:=enrollment_dev_pass}"
psql -v ON_ERROR_STOP=1 --username "$POSTGRES_USER" --dbname "$POSTGRES_DB" <<SQL
CREATE USER student_user WITH PASSWORD '${STUDENT_DB_PASS}';
CREATE SCHEMA schema_students AUTHORIZATION student_user;
CREATE USER enrollment_user WITH PASSWORD '${ENROLLMENT_DB_PASS}';
CREATE SCHEMA schema_enrollments AUTHORIZATION enrollment_user;
SQL
