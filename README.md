# VOID-X Bot — by N1LUX

Standalone WhatsApp bot powered by Baileys. Plain chat messages are ignored — the bot replies only to dot-prefixed commands (`.help`, `.class`, `.pyq ...`) with a short, professional English greeting, creator identity and version/build code. Question paper PDFs are served from the local PYQ library.

**Version:** `1.1.0` · **Build:** `VOIDX-V1.1.0-N1LUX` · **Creator:** `N1LUX`

## Folder layout

```
VOID-X/                        # This standalone bot (self-contained)
├── package.json
├── .env.example
├── Final Exam Qustions/       # 644 PYQ PDFs (12 classes, 106 subjects)
├── src/
└── data/                      # Local WhatsApp session + QR (gitignored)
```

## Start

```powershell
cd "V:\Code Project\Whatapps API\VOID-X"
npm start
```

- A QR code prints in the terminal and is also served at `http://localhost:3001`.
- Scan it with **WhatsApp → Settings → Linked Devices → Link a Device**.
- Session is saved in `VOID-X\data\voidx-session.db`; next start connects automatically.

> Dependencies resolve from the parent `Whatapps API\node_modules` when present. If you clone this repo elsewhere, run `npm install` inside `VOID-X`. The WhatsApp session in `data/` is intentionally gitignored (credentials must never be committed); scan the QR once on first run.

## Commands

Only dot-prefixed commands trigger a reply: a brief hello, `I am VOID-X, a bot by N1LUX`, version/build code and `For all commands and usage, send .help`, followed by the command output. Plain messages (e.g. `Hi`) are ignored. Commands:

| Command | What it does |
| --- | --- |
| `.help` | Full command list, usage and examples |
| `.class` | Lists all available classes with subject/PDF counts |
| `.pyq <class> <year> <subject>` | Sends PDF(s) for one subject |
| `.pyq <class> <year> all` | Sends PDF(s) for **all subjects** of that class and year |

Examples:
```
.class
.pyq 12 2026 Physics
.pyq 10 2025 Mathematics
.pyq 12 2026 all
```

Enter the **class number only** (`12`, `10`, `8` — no `th` needed). Subjects are case-insensitive with shortcuts (`math`, `phy`, `chem`, `sst`, `cs`, etc.) and multi-word names.

## Configuration

Copy `.env.example` to `.env` to override defaults:

- `QUESTIONS_DIR` — path to PYQ folder (default: `VOID-X\Final Exam Qustions` inside this repo, with fallbacks to parent project folder)
- `DATA_DIR` / `SESSION_DB_PATH` — separate WhatsApp session storage
- `PORT` / `QR_WEB` — QR viewer web page (default `3001`, `true`)
- `MAX_PDFS_PER_REQUEST` — max PDFs for a single-subject `.pyq` (default `5`)
- `MAX_ALL_PDFS_PER_REQUEST` — max PDFs for `.pyq <class> <year> all` (default `60`)

## Update on VPS

Bot folder on VPS: `/home/boxd/VPS/VOID-X`

One-time setup (systemd service):

```bash
sudo cp /home/boxd/VPS/VOID-X/deploy/void-x.service /etc/systemd/system/void-x.service
sudo systemctl daemon-reload
sudo systemctl enable --now void-x
sudo systemctl status void-x --no-pager
```

Every future update (pull + restart + logs):

```bash
bash /home/boxd/VPS/VOID-X/deploy/update.sh
```

Or manually:

```bash
cd /home/boxd/VPS/VOID-X
git pull --ff-only origin main
npm install --omit=dev          # only needed when dependencies change
sudo systemctl restart void-x   # systemd
# or without systemd:
pkill -f "node src/index.js" 2>/dev/null || true
sudo -u boxd bash -c 'cd /home/boxd/VPS/VOID-X && nohup node src/index.js > void-x.log 2>&1 &'
tail -n 30 /home/boxd/VPS/VOID-X/void-x.log
```

`data/` is gitignored, so pulling updates will not remove the VPS WhatsApp session. If `data/voidx-session.db` is missing, start the bot and scan the QR once.

### Troubleshooting

- **Requires Node.js >= 22.13** (`node:sqlite` / Baileys 7). On Ubuntu:
  ```bash
  curl -fsSL https://deb.nodesource.com/setup_22.x | bash -
  apt-get install -y nodejs
  node -v   # v22.x or newer
  ```
- **`void-x.log: Permission denied`**: the log file was created by root. Fix ownership:
  ```bash
  chown -R boxd:boxd /home/boxd/VPS/VOID-X
  ```
- **Check logs:** `journalctl -u void-x -n 50 --no-pager` (systemd) or `tail -n 50 /home/boxd/VPS/VOID-X/void-x.log` (nohup).

## Tests

```powershell
npm test
```
