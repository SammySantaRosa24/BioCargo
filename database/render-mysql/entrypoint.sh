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

if ! command -v timeout >/dev/null 2>&1; then
  echo "The MySQL image is missing the timeout utility required for bounded readiness checks." >&2
  exit 1
fi

# Fail immediately with a visible runtime error instead of hiding Node startup
# failures inside the database readiness loop.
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

echo "Waiting for MySQL and the eight BioCargo business tables."
database_ready=false
last_probe_error="MySQL is still initializing."
readiness_deadline=$((SECONDS + 90))
required_tables=(usuario empresa motorista qualificacao veiculo demanda interesse comprovante_entrega)
while (( SECONDS < readiness_deadline )); do
  if ! kill -0 "$MYSQL_PID" 2>/dev/null; then
    wait "$MYSQL_PID" || true
    echo "MySQL exited before becoming ready." >&2
    stop_children 1
  fi

  remaining_seconds=$((readiness_deadline - SECONDS))
  probe_timeout=3
  if (( remaining_seconds < probe_timeout )); then probe_timeout=$remaining_seconds; fi

  if (( probe_timeout > 0 )); then
    if table_list=$(MYSQL_PWD="$MYSQL_PASSWORD" timeout --signal=TERM --kill-after=1s "${probe_timeout}s" \
      mysql --protocol=TCP --connect-timeout=2 --host=127.0.0.1 --port=3306 \
        --user="$MYSQL_USER" --database="$MYSQL_DATABASE" --batch --skip-column-names \
        --execute='SHOW TABLES' 2>&1); then
      missing_table=
      for required_table in "${required_tables[@]}"; do
        table_found=false
        while IFS= read -r listed_table; do
          if [[ "$listed_table" == "$required_table" ]]; then
            table_found=true
            break
          fi
        done <<<"$table_list"
        if [[ "$table_found" != true ]]; then
          missing_table="$required_table"
          break
        fi
      done

      if [[ -z "$missing_table" ]]; then
        database_ready=true
        break
      fi
      last_probe_error="Schema is incomplete; missing table $missing_table."
    else
      last_probe_error="MySQL client readiness probe failed or timed out: $table_list"
    fi
  fi
  sleep 1 || true
done

if [[ "$database_ready" != true ]]; then
  echo "MySQL did not become ready with all eight BioCargo tables within 90 seconds. $last_probe_error" >&2
  stop_children 1
fi

echo "MySQL and schema are ready; starting the Express API."
node /app/src/server.js &
API_PID=$!

# Keep the container alive only while both essential processes are healthy.
set +e
wait -n "$MYSQL_PID" "$API_PID"
process_status=$?
set -e

echo "An essential process exited (status $process_status); stopping the other process." >&2
stop_children 1
