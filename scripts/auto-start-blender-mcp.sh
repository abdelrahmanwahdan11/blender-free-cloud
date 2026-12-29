#!/usr/bin/env bash
# Single-command auto-setup and launcher for Blender 5.2.6 LTS + MCP server.
# Usage:
#   bash scripts/auto-start-blender-mcp.sh           # Install/configure, then run in foreground
#   bash scripts/auto-start-blender-mcp.sh --daemon  # Install/configure, then run detached in background
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
BLENDER_MCP_HOST="${BLENDER_MCP_HOST:-127.0.0.1}"
BLENDER_MCP_PORT="${BLENDER_MCP_PORT:-9876}"
STATE_DIR="$HOME/.local/state/blender-mcp"
mkdir -p "$STATE_DIR"

# 1. Idempotently install/configure Blender, uv, addon, and Allow Online Access.
bash "$SCRIPT_DIR/setup-blender-mcp.sh"

# 2. Launch headless Blender MCP server under Xvfb.
if [ "${1:-}" = "--daemon" ]; then
  if python3 - "$BLENDER_MCP_HOST" "$BLENDER_MCP_PORT" <<'PY'
import socket, sys
try:
    with socket.create_connection((sys.argv[1], int(sys.argv[2])), timeout=1):
        sys.exit(0)
except OSError:
    sys.exit(1)
PY
  then
    echo "Blender MCP server is already listening on ${BLENDER_MCP_HOST}:${BLENDER_MCP_PORT}."
    exit 0
  fi

  nohup bash "$SCRIPT_DIR/start-blender-mcp.sh" \
    </dev/null >>"$STATE_DIR/daemon.log" 2>&1 &
  DAEMON_PID=$!

  for _ in $(seq 1 25); do
    if python3 - "$BLENDER_MCP_HOST" "$BLENDER_MCP_PORT" <<'PY'
import socket, sys
try:
    with socket.create_connection((sys.argv[1], int(sys.argv[2])), timeout=1):
        sys.exit(0)
except OSError:
    sys.exit(1)
PY
    then
      echo "Blender MCP server started (pid=${DAEMON_PID}) on ${BLENDER_MCP_HOST}:${BLENDER_MCP_PORT}."
      exit 0
    fi
    sleep 1
  done

  echo "Timed out waiting for Blender MCP server on ${BLENDER_MCP_HOST}:${BLENDER_MCP_PORT}. Check ${STATE_DIR}/blender.log." >&2
  exit 1
fi

exec bash "$SCRIPT_DIR/start-blender-mcp.sh"
