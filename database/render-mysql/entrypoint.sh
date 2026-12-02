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
    kill -TERM "$MYSQL_PID" 2>/dev/null || true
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
for attempt in $(seq 1 120); do
  if ! kill -0 "$MYSQL_PID" 2>/dev/null; then
    wait "$MYSQL_PID" || true
    echo "MySQL exited before becoming ready." >&2
    exit 1
  fi

  if node --input-type=module >/dev/null 2>&1 <<'NODE'
import mysql from 'mysql2/promise';

const expectedTables = [
  'usuario', 'empresa', 'motorista', 'qualificacao',
  'veiculo', 'demanda', 'interesse', 'comprovante_entrega'
];
let connection;
try {
  connection = await mysql.createConnection({
    host: process.env.DB_HOST,
    port: Number(process.env.DB_PORT),
    user: process.env.DB_USER,
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME,
    connectTimeout: 1500
  });
  const placeholders = expectedTables.map(() => '?').join(',');
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS table_count
       FROM information_schema.tables
      WHERE table_schema = ? AND table_name IN (${placeholders})`,
    [process.env.DB_NAME, ...expectedTables]
  );
  if (Number(rows[0].table_count) !== expectedTables.length) process.exitCode = 1;
} catch {
  process.exitCode = 1;
} finally {
  await connection?.end().catch(() => {});
}
NODE
  then
    database_ready=true
    break
  fi
  sleep 1
done

if [[ "$database_ready" != true ]]; then
  echo "MySQL did not become ready with the complete BioCargo schema within 120 seconds." >&2
  exit 1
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
