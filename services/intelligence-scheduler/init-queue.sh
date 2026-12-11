#!/bin/sh
set -eu
# Runs only on new dedicated volume. psql variable quoting protects SQL data.
export LIFEOS_QUEUE_BOOTSTRAP_PASSWORD="$(cat /run/secrets/queue_worker_password)"
psql -X -v ON_ERROR_STOP=1 --username postgres --dbname lifeos_queue <<'SQL'
\getenv worker_password LIFEOS_QUEUE_BOOTSTRAP_PASSWORD
CREATE ROLE lifeos_queue LOGIN PASSWORD :'worker_password' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOREPLICATION NOBYPASSRLS;
REVOKE ALL ON DATABASE lifeos_queue FROM PUBLIC;
REVOKE CONNECT ON DATABASE postgres, template1 FROM PUBLIC;
GRANT CONNECT,CREATE ON DATABASE lifeos_queue TO lifeos_queue;
REVOKE CREATE ON SCHEMA public FROM PUBLIC;
SQL
unset LIFEOS_QUEUE_BOOTSTRAP_PASSWORD
