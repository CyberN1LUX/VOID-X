#!/usr/bin/env bash
# VOID-X one-command VPS fix/update + non-stop background runner
# Run: bash /home/boxd/VPS/VOID-X/deploy/update.sh
set -euo pipefail

APP_DIR=/home/boxd/VPS/VOID-X
NODE_BIN=/usr/bin/node

cd "$APP_DIR"

# 1. Node >= 22.13 check (NodeSource installs to /usr/bin/node)
if [ ! -x "$NODE_BIN" ]; then NODE_BIN=$(command -v node || true); fi
if [ -z "$NODE_BIN" ]; then
  echo "ERROR: Node.js not found. Install Node 22 first." >&2
  exit 1
fi
NODE_MAJOR=$("$NODE_BIN" -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "ERROR: Node.js >= 22.13 required, found $("$NODE_BIN" -v) at $NODE_BIN" >&2
  exit 1
fi
echo "==> Node: $("$NODE_BIN" -v) ($NODE_BIN)"

# 2. Pull the latest code
echo "==> Pulling latest code"
git pull --ff-only origin main

# 3. Fix ownership so boxd can write logs and the session DB
chown -R boxd:boxd "$APP_DIR"

# 4. Install + enable systemd service (auto-restart on crash) and (re)start bot
if command -v systemctl >/dev/null 2>&1; then
  echo "==> Installing systemd service (Restart=always)"
  cp "$APP_DIR/deploy/void-x.service" /etc/systemd/system/void-x.service
  systemctl daemon-reload
  systemctl enable void-x >/dev/null 2>&1 || true
  # Stop service and free port 3001 from any stale nohup process before starting
  systemctl stop void-x 2>/dev/null || true
  sudo fuser -k 3001/tcp 2>/dev/null || true
  pkill -9 -f "src/index.js" 2>/dev/null || true
  systemctl start void-x
  echo "==> Service status"
  systemctl status void-x --no-pager -n 15 || true
  echo "==> Recent logs"
  journalctl -u void-x -n 20 --no-pager || true
else
  echo "==> Starting background restart loop (no systemd)"
  sudo fuser -k 3001/tcp 2>/dev/null || true
  pkill -9 -f "src/index.js" 2>/dev/null || true
  sleep 1
  sudo -u boxd bash -c "cd '$APP_DIR' && nohup bash -c 'while true; do $NODE_BIN src/index.js >> void-x.log 2>&1; echo \"[VOID-X] exited, restarting in 5s\" >> void-x.log; sleep 5; done' >/dev/null 2>&1 &"
  sleep 2
  echo "==> Recent logs"
  tail -n 20 "$APP_DIR/void-x.log"
fi

echo "==> Done: VOID-X is running non-stop in background."
