#!/usr/bin/env bash
# Starts Blender headless under Xvfb with software OpenGL so mcp-for-blender's
# socket server and bpy.app.timers event loop stay active.
# (blender --background / -b is explicitly unsupported by mcp-for-blender.)
set -euo pipefail

export PATH="$HOME/.local/bin:/opt/pipx/bin:$PATH"

BLENDER_BIN="${BLENDER_BIN:-$HOME/.local/bin/blender}"
BLENDER_MCP_HOST="${BLENDER_MCP_HOST:-127.0.0.1}"
BLENDER_MCP_PORT="${BLENDER_MCP_PORT:-9876}"
SCREEN_GEOMETRY="${BLENDER_XVFB_SCREEN:-1280x720x24}"
STATE_DIR="$HOME/.local/state/blender-mcp"
RUNTIME_DIR="$STATE_DIR/runtime"
LOG_FILE="$STATE_DIR/blender.log"

mkdir -p "$STATE_DIR" "$RUNTIME_DIR"
chmod 700 "$RUNTIME_DIR"

if [ ! -x "$BLENDER_BIN" ]; then
  echo "Blender not found at $BLENDER_BIN. Run scripts/setup-blender-mcp.sh first." >&2
  exit 1
fi

if ! command -v xvfb-run >/dev/null 2>&1; then
  echo "xvfb-run not found. Run scripts/setup-blender-mcp.sh first." >&2
  exit 1
fi

# Avoid spawning a duplicate instance when the MCP socket is already listening.
if python3 - "$BLENDER_MCP_HOST" "$BLENDER_MCP_PORT" <<'PY'
import socket, sys
host, port = sys.argv[1], int(sys.argv[2])
try:
    with socket.create_connection((host, port), timeout=1):
        sys.exit(0)
except OSError:
    sys.exit(1)
PY
then
  echo "Blender MCP server is already listening on ${BLENDER_MCP_HOST}:${BLENDER_MCP_PORT}."
  exit 0
fi

echo "Starting headless Blender MCP server on ${BLENDER_MCP_HOST}:${BLENDER_MCP_PORT} (log: ${LOG_FILE})..."
xvfb-run -a -s "-screen 0 ${SCREEN_GEOMETRY}" \
  env -u WAYLAND_DISPLAY XDG_RUNTIME_DIR="$RUNTIME_DIR" LIBGL_ALWAYS_SOFTWARE=1 \
  "$BLENDER_BIN" --online-mode -noaudio 2>&1 | tee "$LOG_FILE"
