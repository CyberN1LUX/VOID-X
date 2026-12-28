#!/usr/bin/env bash
# VOID-X VPS update script — run: bash /home/boxd/VPS/VOID-X/deploy/update.sh
set -euo pipefail

cd /home/boxd/VPS/VOID-X

NODE_MAJOR=$(node -p "process.versions.node.split('.')[0]")
if [ "$NODE_MAJOR" -lt 22 ]; then
  echo "ERROR: Node.js >= 22.13 required, found $(node -v). Upgrade Node first." >&2
  exit 1
fi

echo "==> Pulling latest code"
git pull --ff-only origin main

if systemctl is-enabled --quiet void-x 2>/dev/null; then
  echo "==> Restarting systemd service"
  sudo systemctl restart void-x
  sudo systemctl status void-x --no-pager -n 20
else
  echo "==> Restarting node process (no systemd service yet)"
  pkill -f "node src/index.js" 2>/dev/null || true
  sleep 1
  sudo chown boxd:boxd /home/boxd/VPS/VOID-X/void-x.log 2>/dev/null || true
  sudo -u boxd bash -c 'cd /home/boxd/VPS/VOID-X && nohup node src/index.js > void-x.log 2>&1 &'
  sleep 2
  echo "==> Recent logs"
  tail -n 30 /home/boxd/VPS/VOID-X/void-x.log
fi
