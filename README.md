# VOID-X Bot — by N1LUX

Standalone WhatsApp bot powered by Baileys. Every message receives a short, professional English greeting with creator identity and version/build code, plus a pointer to `.help`. Question paper PDFs are served from the local PYQ library.

**Version:** `1.0.0` · **Build:** `VOIDX-V1.0.0-N1LUX` · **Creator:** `N1LUX`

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

Every incoming message gets a brief hello, `I am VOID-X, a bot by N1LUX`, version/build code and `For all commands and usage, send .help`. Commands:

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

## Tests

```powershell
npm test
```
