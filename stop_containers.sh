#!/usr/bin/env bash
# Stop the Node Hub stack.
#
#   ./stop_containers.sh          stop; the Postgres volume (data) survives
#   ./stop_containers.sh wipe     stop AND delete the volume — full DB reset;
#                                 the next start re-initializes and reseeds
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")"

ARGS=(-f compose.yaml down --remove-orphans)
[[ "${1:-}" == "wipe" ]] && ARGS+=(-v)
docker compose "${ARGS[@]}"
