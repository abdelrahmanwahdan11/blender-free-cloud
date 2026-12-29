#!/usr/bin/env bash
# Idempotent setup script for Blender LTS + uv + mcp-for-blender (blender-mcp).
# Safe to run repeatedly on fresh or existing Ubuntu/Debian cloud VMs.
set -euo pipefail

BLENDER_VERSION="${BLENDER_VERSION:-5.2.6}"
BLENDER_MAJOR_MINOR="${BLENDER_VERSION%.*}"
BLENDER_MCP_PORT="${BLENDER_MCP_PORT:-9876}"
BLENDER_MCP_BIND_ADDRESS="${BLENDER_MCP_BIND_ADDRESS:-localhost}"

INSTALL_ROOT="$HOME/.local/opt"
BIN_DIR="$HOME/.local/bin"
TARGET_DIR="$INSTALL_ROOT/blender-${BLENDER_VERSION}-linux-x64"
ADDONS_DIR="$HOME/.config/blender/${BLENDER_MAJOR_MINOR}/scripts/addons"
STATE_DIR="$HOME/.local/state/blender-mcp"

mkdir -p "$INSTALL_ROOT" "$BIN_DIR" "$ADDONS_DIR" "$STATE_DIR"

# Ensure ~/.bashrc does not exit early in non-interactive shells and exports ~/.local/bin.
if [ -f "$HOME/.bashrc" ]; then
  sed -i '/case \$- in/,/esac/d' "$HOME/.bashrc" 2>/dev/null || true
fi
grep -qxF 'export PATH="$HOME/.local/bin:$PATH"' "$HOME/.bashrc" 2>/dev/null \
  || echo 'export PATH="$HOME/.local/bin:$PATH"' >> "$HOME/.bashrc"
export PATH="$BIN_DIR:$PATH"

install_apt_packages() {
  if command -v apt-get >/dev/null 2>&1 && command -v sudo >/dev/null 2>&1; then
    echo "Installing missing system packages: $*"
    sudo apt-get update -qq
    sudo DEBIAN_FRONTEND=noninteractive apt-get install -y --no-install-recommends "$@"
  else
    echo "Missing packages ($*) and apt-get/sudo unavailable; please install them manually." >&2
    exit 1
  fi
}

# 1. Ensure base CLI tools and Xvfb (required because mcp-for-blender cannot run under blender -b).
MISSING_PKGS=()
command -v curl >/dev/null 2>&1 || MISSING_PKGS+=(curl ca-certificates)
command -v tar >/dev/null 2>&1 || MISSING_PKGS+=(tar)
command -v xz >/dev/null 2>&1 || MISSING_PKGS+=(xz-utils)
command -v xvfb-run >/dev/null 2>&1 || MISSING_PKGS+=(xvfb)
if [ "${#MISSING_PKGS[@]}" -gt 0 ]; then
  install_apt_packages "${MISSING_PKGS[@]}"
fi

# 2. Ensure uv and uvx are installed and on PATH.
if ! command -v uv >/dev/null 2>&1 || ! command -v uvx >/dev/null 2>&1; then
  if [ -x "$HOME/.local/bin/uv" ] && [ -x "$HOME/.local/bin/uvx" ]; then
    export PATH="$HOME/.local/bin:$PATH"
  else
    echo "Installing uv..."
    curl -LsSf https://astral.sh/uv/install.sh | sh
    export PATH="$HOME/.local/bin:$PATH"
  fi
fi

# 3. Install Blender LTS (user-local, no root required).
if [ ! -x "$TARGET_DIR/blender" ]; then
  echo "Downloading Blender ${BLENDER_VERSION} LTS..."
  ARCHIVE="$INSTALL_ROOT/blender-${BLENDER_VERSION}-linux-x64.tar.xz"
  URL="https://download.blender.org/release/Blender${BLENDER_MAJOR_MINOR}/blender-${BLENDER_VERSION}-linux-x64.tar.xz"
  curl -fL --retry 3 -o "$ARCHIVE" "$URL"
  tar -xf "$ARCHIVE" -C "$INSTALL_ROOT"
  rm -f "$ARCHIVE"
else
  echo "Blender ${BLENDER_VERSION} already installed at $TARGET_DIR"
fi

ln -sfn "$TARGET_DIR" "$INSTALL_ROOT/blender"
ln -sfn "$TARGET_DIR/blender" "$BIN_DIR/blender"

# Ensure Blender runtime shared libraries are available.
if ldd "$TARGET_DIR/blender" | grep -q "not found"; then
  install_apt_packages \
    libgl1 libgl1-mesa-dri libglu1-mesa libegl1 \
    libxi6 libxkbcommon0 libxkbcommon-x11-0 \
    libsm6 libice6 libxrender1 libxinerama1 libfontconfig1
  if ldd "$TARGET_DIR/blender" | grep -q "not found"; then
    echo "Unresolved shared libraries remain for Blender:" >&2
    ldd "$TARGET_DIR/blender" | grep "not found" >&2
    exit 1
  fi
fi

# 4. Install mcp-for-blender addon (compatibility wrapper blender-mcp delegates to mcp-for-blender).
if [ ! -f "$ADDONS_DIR/blender_mcp.py" ] || [ "${FORCE_ADDON_UPDATE:-0}" = "1" ]; then
  echo "Installing MCP for Blender addon to $ADDONS_DIR..."
  uvx mcp-for-blender install-addon --addons-dir "$ADDONS_DIR"
else
  echo "MCP for Blender addon already installed at $ADDONS_DIR/blender_mcp.py"
fi

# Pre-warm uvx cache for the command configured in .antigravity/mcp_config.json.
uvx blender-mcp --help >/dev/null 2>&1 || true

# 5. Enable Allow Online Access and blender_mcp addon, and persist userpref.blend if changed.
echo "Configuring Blender preferences (Allow Online Access + blender_mcp addon)..."
BLENDER_MCP_PORT="$BLENDER_MCP_PORT" \
BLENDER_MCP_BIND_ADDRESS="$BLENDER_MCP_BIND_ADDRESS" \
"$BIN_DIR/blender" --background --python-expr '
import os, sys
import addon_utils, bpy

port = int(os.environ.get("BLENDER_MCP_PORT", "9876"))
bind_address = os.environ.get("BLENDER_MCP_BIND_ADDRESS", "localhost")
prefs = bpy.context.preferences
changed = False

if hasattr(prefs.system, "use_online_access") and not prefs.system.use_online_access:
    prefs.system.use_online_access = True
    changed = True

loaded, enabled = addon_utils.check("blender_mcp")
if not enabled:
    res = bpy.ops.preferences.addon_enable(module="blender_mcp")
    if "FINISHED" not in res:
        print(f"Failed to enable blender_mcp: {res}", file=sys.stderr)
        sys.exit(1)
    changed = True

addon_entry = prefs.addons.get("blender_mcp")
if addon_entry is None:
    print("blender_mcp missing from prefs.addons after enable", file=sys.stderr)
    sys.exit(1)

ap = addon_entry.preferences
if hasattr(ap, "auto_start_server") and not ap.auto_start_server:
    ap.auto_start_server = True
    changed = True
if hasattr(ap, "port") and ap.port != port:
    ap.port = port
    changed = True
if hasattr(ap, "bind_address") and ap.bind_address != bind_address:
    ap.bind_address = bind_address
    changed = True

userpref_path = bpy.utils.user_resource("CONFIG", path="userpref.blend")
if changed or not os.path.exists(userpref_path):
    res = bpy.ops.wm.save_userpref()
    if "FINISHED" not in res:
        print(f"Failed to save userpref: {res}", file=sys.stderr)
        sys.exit(1)
    print(f"Saved Blender preferences to {userpref_path}")
else:
    print("Blender preferences already configured.")

print({
    "blender": bpy.app.version_string,
    "use_online_access": getattr(prefs.system, "use_online_access", None),
    "blender_mcp_enabled": addon_utils.check("blender_mcp")[1],
    "auto_start_server": getattr(ap, "auto_start_server", None),
    "bind_address": getattr(ap, "bind_address", None),
    "port": getattr(ap, "port", None),
})
'

echo "Setup complete: Blender ${BLENDER_VERSION} LTS, $(uv --version), and blender_mcp ready."
