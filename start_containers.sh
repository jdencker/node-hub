#!/usr/bin/env bash
# Bring up the full Node Hub stack: Postgres + hub API + web UI.
#
#   ./start_containers.sh          dev  — UI on :3003, API debug on 127.0.0.1:8000
#   ./start_containers.sh prod     prod — layers compose.prod.yaml (UI on :80,
#                                         restart policies)
#
# All runtime configuration lives in ./.env. Compose injects its NODE_HUB_*
# values into the backend and maps the database values into PostgreSQL.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

if [[ ! -f .env ]]; then
  echo "ERROR: missing ./.env." >&2
  echo "       cp .env.example .env" >&2
  echo "       Then set NODE_HUB_DATABASE_PASSWORD." >&2
  exit 1
fi

COMPOSE_ARGS=(-f compose.yaml)
[[ "${1:-}" == "prod" ]] && COMPOSE_ARGS+=(-f compose.prod.yaml)

docker compose "${COMPOSE_ARGS[@]}" up -d --build
echo
docker compose "${COMPOSE_ARGS[@]}" ps