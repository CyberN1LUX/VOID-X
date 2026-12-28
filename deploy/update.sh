#!/usr/bin/env bash
# VOID-X VPS update script — run: bash /home/boxd/VPS/VOID-X/deploy/update.sh
set -euo pipefail

cd /home/boxd/VPS/VOID-X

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
  sudo -u boxd bash -c 'cd /home/boxd/VPS/VOID-X && nohup node src/index.js > void-x.log 2>&1 &'
  sleep 2
  echo "==> Recent logs"
  tail -n 30 void-x.log
fi
