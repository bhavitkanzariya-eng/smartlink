#!/usr/bin/env bash

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

cd "$ROOT_DIR"

if [[ ! -f ".env" ]]; then
  cp .env.example .env
  echo "Created .env from .env.example"
fi

if [[ ! -d "node_modules" ]]; then
  echo "Installing dependencies..."
  npm install
fi

set -a
source .env
set +a

STORAGE_MODE="file"
RUN_TARGET="${1:-}"
if [[ "${RUN_TARGET}" == "--postgres" || "${RUN_TARGET}" == "--supabase" ]]; then
  STORAGE_MODE="postgres"
fi

if [[ "${RUN_TARGET}" == "--supabase" ]]; then
  DATABASE_SSL_MODE="${DATABASE_SSL_MODE:-require}"
  DATABASE_SSL_REJECT_UNAUTHORIZED="${DATABASE_SSL_REJECT_UNAUTHORIZED:-false}"

  if [[ -z "${DATABASE_URL:-}" ]]; then
    echo "Supabase mode requires DATABASE_URL in .env."
    exit 1
  fi

  if [[ "${DATABASE_URL}" == *"[YOUR-PASSWORD]"* ]]; then
    echo "Supabase mode requires DATABASE_URL with a real DB password (placeholder detected)."
    exit 1
  fi
fi

API_PORT="${API_PORT:-4000}"
API_HOST="${API_HOST:-127.0.0.1}"
WEB_PORT="${WEB_PORT:-5173}"
WEB_HOST="${WEB_HOST:-127.0.0.1}"

find_open_port() {
  local preferred_port="$1"
  local host="$2"
  local attempts="$3"
  local port="${preferred_port}"
  local end=$((preferred_port + attempts))

  while [[ "${port}" -lt "${end}" ]]; do
    if node -e "
      const net = require('net');
      const port = Number(process.argv[1]);
      const host = process.argv[2];
      const server = net.createServer();
      server.once('error', () => process.exit(1));
      server.once('listening', () => server.close(() => process.exit(0)));
      server.listen(port, host);
    " "${port}" "${host}" >/dev/null 2>&1; then
      echo "${port}"
      return 0
    fi
    port=$((port + 1))
  done

  return 1
}

API_PORT_SELECTED="$(find_open_port "${API_PORT}" "${API_HOST}" 50 || true)"
WEB_PORT_SELECTED="$(find_open_port "${WEB_PORT}" "${WEB_HOST}" 50 || true)"

if [[ -z "${API_PORT_SELECTED}" || -z "${WEB_PORT_SELECTED}" ]]; then
  echo "Unable to find open ports for SmartLine startup."
  exit 1
fi

if [[ "${API_PORT_SELECTED}" != "${API_PORT}" ]]; then
  echo "API port ${API_PORT} is busy. Using ${API_PORT_SELECTED} instead."
fi

if [[ "${WEB_PORT_SELECTED}" != "${WEB_PORT}" ]]; then
  echo "Web port ${WEB_PORT} is busy. Using ${WEB_PORT_SELECTED} instead."
fi

echo "Starting SmartLine locally"
echo "Web: http://${WEB_HOST}:${WEB_PORT_SELECTED}"
echo "API: http://${API_HOST}:${API_PORT_SELECTED}/api/health"
echo "Storage backend: ${STORAGE_MODE}"
if [[ "${STORAGE_MODE}" == "postgres" ]]; then
  echo "DB SSL mode: ${DATABASE_SSL_MODE:-disable}"
fi

exec env \
  STORAGE_BACKEND="${STORAGE_MODE}" \
  API_HOST="${API_HOST}" \
  API_PORT="${API_PORT_SELECTED}" \
  APP_BASE_URL="http://${WEB_HOST}:${WEB_PORT_SELECTED}" \
  WEB_PORT="${WEB_PORT_SELECTED}" \
  VITE_API_BASE_URL="http://${API_HOST}:${API_PORT_SELECTED}/api/v1" \
  DATABASE_SSL_MODE="${DATABASE_SSL_MODE:-disable}" \
  DATABASE_SSL_REJECT_UNAUTHORIZED="${DATABASE_SSL_REJECT_UNAUTHORIZED:-false}" \
  npm run dev
