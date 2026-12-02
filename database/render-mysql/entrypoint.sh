#!/usr/bin/env bash
set -Eeuo pipefail

: "${MYSQL_DATABASE:=biocargo}"
: "${MYSQL_USER:=biocargo_app}"
: "${MYSQL_PASSWORD:?MYSQL_PASSWORD must be configured in the Render dashboard}"
: "${MYSQL_ROOT_PASSWORD:?MYSQL_ROOT_PASSWORD must be configured in the Render dashboard}"
: "${SESSION_SECRET:?SESSION_SECRET must be configured in the Render dashboard}"
: "${CORS_ORIGINS:?CORS_ORIGINS must be configured in the Render dashboard}"

if [[ "$MYSQL_DATABASE" != "biocargo" || "$MYSQL_USER" != "biocargo_app" ]]; then
  echo "This demo image requires MYSQL_DATABASE=biocargo and MYSQL_USER=biocargo_app." >&2
  exit 1
fi

export DB_HOST=127.0.0.1
export DB_PORT=3306
export DB_NAME="$MYSQL_DATABASE"
export DB_USER="$MYSQL_USER"
export DB_PASSWORD="$MYSQL_PASSWORD"
export DB_CONNECTION_LIMIT=5
export UPLOADS_DIR="${UPLOADS_DIR:-/tmp/biocargo-uploads}"
export NODE_ENV=production

node --version
mkdir -p "$UPLOADS_DIR"

MYSQL_PID=
API_PID=

stop_children() {
  local status="$1"
  trap - TERM INT

  if [[ -n "$API_PID" ]] && kill -0 "$API_PID" 2>/dev/null; then
    kill -TERM "$API_PID" 2>/dev/null || true
  fi
  if [[ -n "$MYSQL_PID" ]] && kill -0 "$MYSQL_PID" 2>/dev/null; then
    MYSQL_PWD="$MYSQL_ROOT_PASSWORD" timeout --signal=TERM --kill-after=1s 3s \
      mysqladmin --protocol=TCP --host=127.0.0.1 --port=3306 --user=root shutdown \
      >/dev/null 2>&1 || kill -TERM "$MYSQL_PID" 2>/dev/null || true
  fi

  [[ -z "$API_PID" ]] || wait "$API_PID" 2>/dev/null || true
  [[ -z "$MYSQL_PID" ]] || wait "$MYSQL_PID" 2>/dev/null || true
  exit "$status"
}

trap 'stop_children 0' TERM INT

echo "Starting MySQL 8.0.46 on loopback."
/usr/local/bin/docker-entrypoint.sh mysqld --bind-address=127.0.0.1 --port=3306 --mysqlx=0 &
MYSQL_PID=$!

echo "Starting the Express API while MySQL initializes; readiness remains closed until the database and session store are ready."
node /app/src/server.js &
API_PID=$!

# Keep the container alive only while both essential processes are healthy.
set +e
wait -n "$MYSQL_PID" "$API_PID"
process_status=$?
set -e

echo "An essential process exited (status $process_status); stopping the other process." >&2
stop_children 1
