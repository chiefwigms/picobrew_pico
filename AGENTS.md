# AGENTS.md

Guidance for AI agents and contributors working in this repository.

> **Read `handoff.md` before you touch anything.** It contains the repo map, the invariants that must not break, and the list of traps that have already cost time. `status.md` is the live task tracker; `REVIEW.md` is the full findings record.

---

## Current state — read this first

The working tree contains an **in-flight modernization** (React SPA + SQLite) that is **not yet working**. `master` is the last known-good state.

| | State |
|---|---|
| `master` (`36acae3`) | Boots, serves the legacy Jinja UI. **Stable, but CI is red** (`webargs==9.2.0` does not exist on PyPI, so *every* install job fails; plus lint drift). |
| Working tree | Boots, the API works, the SPA loads with its assets, the correctness fixes are covered by tests, and all four CI lint gates are clean. **Phase 0 is done.** Remaining gaps are tracked in `status.md` (Phase 2 / 3). |

Do not assume the working tree runs. Verify with the commands below before and after any change.

---

## Stack

- **Framework**: Flask 3 + Flask-SocketIO 5 + eventlet 0.40 (not plain Flask)
- **Language**: Python **3.9 – 3.11**. **3.11 is the target** for the Raspberry Pi OS Bookworm deployment.
  - The floor is **3.9**, not 3.8: `eventlet==0.40.0` and `MarkupSafe==3.0.1` both require `>=3.9`. `bleak==0.22.0` caps the range at `<3.13`.
  - ⚠️ `requirements.txt` pins `webargs==8.7.1`. **9.x was never published to PyPI** — a `webargs==9.2.0` pin makes *every* `pip install -r requirements.txt` fail, on every Python version. Check that a pin exists before trusting it.
- **Frontend**: React 18 + Vite 5 + Tailwind 3 + React Query + Chart.js + socket.io-client (in `frontend/`)
- **Entry point**: `python server.py` (not `python -m flask`)
- **Default port**: 80 (requires sudo/admin)
- **Data**: JSON files for recipes/devices; SQLite (`app/picobrew.db`) for session history
- **Config**: `ruamel.yaml` → `config.yaml` (gitignored, auto-created from `config.example.yaml`)

---

## Commands

```bash
# Install deps
pip install -r requirements.txt

# Run server
python server.py [host] [port]

# Run tests  — see "Gotchas" below: no flags allowed
python -m pytest          # a bare `pytest` on PATH may be a different interpreter

# Lint (matches CI exactly)
flake8 ./app --count --select=E9,F63,F7,F82 --show-source --statistics
flake8 ./app --count --select=W291,W293 --show-source --statistics
flake8 ./app --count --select=E20,E211,E22,E224,E225,E226,E227,E228,E231,E241,E251,E27 --show-source --statistics
flake8 ./app --count --select=W391,E301,E302,E303,E304,E309 --show-source --statistics

# Build the web UI  — REQUIRED for `/` to work from a source checkout
cd frontend && npm ci && npm run build    # outputs to app/static/react/
#   On Windows run it from the REAL path: Vite resolves `root` through the
#   realpath, so under a junction `path.relative` returns an absolute path
#   and Rollup rejects the HTML entry ("neither absolute nor relative paths").

# Frontend dev server (port 3000; proxies /api and /socket.io to :80)
cd frontend && npm run dev
```

CI runs on push to `master` and on PRs against `master`: a `frontend` job (Node 20 — builds the SPA and asserts the `/static/react/assets/` URLs) plus a `build` matrix of **3 Python versions × 3 OSes** (`3.9`/`3.10`/`3.11` × `macos-15-intel`/`ubuntu-24.04`/`windows-latest`), plus two extra legs on `ubuntu-latest`.

Two runner facts that are not obvious:

- **macOS must be Intel.** The arm64 images (`macos-latest`, `macos-15`) ship no x64 builds of Python 3.9/3.10 and `setup-python` cannot install them there.
- **Linux is pinned to `ubuntu-24.04`.** `ubuntu-latest` is now Ubuntu 26.04, and `actions/python-versions` publishes no Python 3.9 x64 build for 26.04 — `ubuntu-latest` therefore fails the 3.9 leg with *"The version '3.9' with architecture 'x64' was not found for Ubuntu 26.04"*. The 3.10/3.11 legs still run on `ubuntu-latest` via `include:`.

The `actions/*` steps are on their Node 24 majors (checkout v5, setup-python v6, setup-node v5, upload/download-artifact v5); Node 20 is deprecated on GitHub runners.

---

## Gotchas

These have already cost time. Read before debugging.

1. **`pytest` must be run with NO arguments.** `server.py:9` inspects `sys.argv` and calls `sys.exit()` unless its length is 1 or 3. `pytest -q` → `INTERNALERROR` and zero tests run. Use `pytest`, then read the output.
2. **`tests/unit/test_recipe_import.py:4` must use `from unittest import mock`**, not `import mock`. The PyPI `mock` backport was removed from `requirements.txt`.
3. **`tests/functional/test_index.py:3` calls `create_app()` at module import time.** A `create_app` failure therefore surfaces as a **collection error**, not a test failure — easy to misread.
4. **`create_app()` must call `init_db()` inside the app context.** `db.py` resolves `BASE_PATH` via the `current_app` proxy, which is unbound outside an app context. The `with app.app_context():` block in `app/__init__.py` is the correct home for it.
5. **Local env ≠ `requirements.txt`.** Installed versions may be newer than the pins (locally: Flask 3.1.3 vs pinned 3.0.0, Werkzeug 3.1.8 vs 3.0.1). Verify a pin with `pip index versions <pkg>` or `pip download --python-version X -r requirements.txt` before assuming it resolves.
6. **Socket.IO event names carry a `|<uid>` suffix** — `'brew_session_update|{uid}'`. The backend emits suffixed names; Socket.IO matches exactly. The legacy JS subscribes with the suffix (`app/static/js/brew_graph_socketio.js:12`).
7. **`routes_api.py` imports at the bottom** (`secure_filename`, `platform` at lines 632-633). Works at call time; move them up if you touch that file.
8. **`.github/backup juba files/` is a 125 MB untracked duplicate of the whole repo.** Never `git add .` at the repo root while it exists. Delete it.
9. **`app/recipes/` and `app/sessions/` contents are gitignored** except `.gitkeep`. Don't force-add them.
10. **The editor reformats whole files on save.** `edit`/`write` on a Python file runs a black-style formatter over the *entire* file — a one-line change comes back as a 250-line diff. Apply source patches with a script that does exact string replacement and asserts the anchor; keep the edit tool for docs.
11. **Session type names are a single vocabulary.** `config.py:resolve_session_type()` resolves any casing to a `SessionType`. Use it in new routes instead of comparing strings.
12. **Run git as `git -C <repo>`, not `cd <repo>; git`.** The shell form breaks on Windows and on paths containing spaces. `routes_server.py:git()` wraps it.

---

## Architecture

```
server.py
  └─> app/__init__.py:create_app()
        ├─ Creates Flask app + CORS + SocketIO
        ├─ Registers the `main` blueprint
        ├─ Loads config.yaml (auto-created from config.example.yaml if missing)
        ├─ app.config.from_mapping(BASE_PATH, RECIPES_PATH, SESSIONS_PATH, FIRMWARE_PATH, SERVER_CONFIG)
        ├─ with app.app_context():        ← init_db(), restore_active_sessions(), initialize_data()
        ├─ Creates data directories (recipes/ & sessions/ with all subdirs)
        ├─ Rehydrates active sessions from config.yaml aliases
        └─ Optionally starts the Tilt monitoring thread (config: tilt_monitoring=true)
```

- `app.config['BASE_PATH']` = repo root; `RECIPES_PATH` and `SESSIONS_PATH` are subdirs
- Routes live in `app/main/routes_*.py` (split by device/area, not a single file)
- The `main` blueprint is defined in `app/main/__init__.py`; route modules are imported at the bottom of that file

### Route map

| File | Responsibility |
|---|---|
| `routes_api.py` | **New.** JSON REST API for the SPA: `/api/devices`, `/api/recipes/*`, `/api/sessions/*`, `/api/system/*`, `/api/support` |
| `routes_frontend.py` | Legacy Jinja UI pages + `/sync_recipe` + `/device/<uid>/sessions/<type>` + `/recipes/<machine_type>` |
| `routes_devices.py` | Legacy device registration/aliasing |
| `routes_server.py` | Legacy server config, `/setup`, logs, backup |
| `routes_support.py` | Support/documentation pages |
| `routes_pico_api.py` | Pico S/C/Pro device REST API — **frozen contract, real firmware calls it** |
| `routes_zymatic_api.py` | Zymatic device REST API — frozen |
| `routes_zseries_api.py` | ZSeries device REST API — frozen |
| `routes_picoferm_api.py` | PicoFerm fermentation REST API |
| `routes_picostill_api.py` | PicoStill distillation REST API |
| `routes_iSpindel_api.py` | iSpindel hydrometer REST API |
| `routes_tilt_api.py` | Tilt hydrometer REST API |

**The device-facing `/API/*` routes are a frozen contract.** Real PicoBrew/Zymatic/ZSeries firmware calls them with specific names, shapes, and status codes. Do not rename, reorder, or change response shapes without hardware to test against.

### Data model

- **Recipes** — JSON files under `app/recipes/{pico,zymatic,zseries}/` (+ `archive/`). Glob pattern `[!._]*.json` (excludes dotfiles). Parsed by `recipe_parser.py` into `PicoBrewRecipe` / `ZymaticRecipe` / `ZSeriesRecipe`.
- **Sessions** — JSON files under `app/sessions/{brew,ferm,still,iSpindel,tilt}/{active,archive}/`. Written **incrementally while brewing** (streaming, not buffered); closed and moved to `archive/` on session end.
- **In-memory session registries** — `app/main/session_parser.py`: `active_brew_sessions`, `active_ferm_sessions`, `active_still_sessions`, `active_iSpindel_sessions`, `active_tilt_sessions`. Repopulated on boot by `restore_active_sessions()`.
- **Devices** — aliases in `config.yaml` under `aliases: {MachineType: {uid: name}}`.
- **SQLite** (`app/picobrew.db`, schema in `app/main/db.py`) — tables `sessions`, `devices`, `recipes`, `settings`.
  - `sessions` is **live**: written by `model.py` on session cleanup, read by `routes_frontend.py:_paginated_sessions` → `/api/sessions/<type>`.
  - `devices`, `recipes`, `settings` are **written only by `scripts/migrate_all_to_db.py` and never read by the app.** See open decision D1 in `status.md`.
- **Live updates** — `socketio.emit('brew_session_update|{uid}', data)` pushes graph data to the browser.

### Frontend

- `frontend/` — React 18 + Vite SPA. Builds to `app/static/react/` (`vite.config.js` `build.outDir`).
- Served at `/` by `routes_frontend.py:33-35` via `send_file`; when the bundle is missing, `index()` falls back to the legacy Jinja dashboard.
- **The build output is gitignored and is built by CI and by the Dockerfile's `node:20-alpine` stage.** A fresh clone must run `npm ci && npm run build` (or use the image).
- Vite must emit **relative** asset paths (`base: '/static/react/'`) — Flask only serves `/static/<path:filename>`, so absolute `/assets/...` URLs 404. The CI `frontend` job asserts this.
- Dev server on port 3000 proxies `/api` and `/socket.io` to `localhost:80` (`vite.config.js`).
- **The legacy Jinja UI is still fully routed** at `/pico_recipes`, `/zseries_recipes`, `/brew_history`, `/setup`, `/devices`, `/support/*`. Two UIs currently share one backend.

---

## Testing

- `test_server.py` at repo root provides the `app` fixture used by functional tests
- `tests/unit/` — unit tests (session_parser, recipe_import)
- `tests/functional/` — integration tests (API endpoints, page loading)
- `tests/functional/test_api_recipes.py`, `test_api_sessions.py`, `test_api_system.py` — Phase 1 regression tests
- Run with `python -m pytest` — **no flags** (see Gotchas)
- `tests/unit/test_session_parser.py::test_epoch_millis_converter` is **skipped on Windows** (pre-1970 timestamp + `dateutil.tz.tzlocal()`, which calls `time.localtime()` with a negative value). A representative post-1970 conversion is asserted on every platform.

---

## Docker

- `Dockerfile` is multi-stage: `node:20-alpine` builds the SPA, `python:3.10-slim` ships it.
- Linux deps required: `bluez libbluetooth-dev git gcc g++`
- The Dockerfile does `git init && git remote add origin ... && git checkout --track origin/master` before `COPY .`. The clone only seeds `.git` (and any file the build context no longer has); the source that ships is the **build context**, so in-flight work does ship.
- The frontend is staged at `/build/frontend` so Vite's `../app/static/react` outDir resolves inside the node stage.
- `.dockerignore` excludes `frontend/node_modules/`, `app/static/react/` and `.github/backup juba files/`.
- `docker-compose.yml` includes nginx SSL termination; `docker-compose-no-ssl.yml` for non-ZSeries devices
- Generate SSL certs with `scripts/docker/nginx/ssl_certificates.sh`

---

## Auto-start on boot (new)

```bash
sudo ./scripts/setup_service.sh      # installs /etc/systemd/system/brewpi.service
sudo systemctl enable --now brewpi.service
journalctl -u brewpi.service -f
```

Template: `scripts/brewpi.service`. Sets `SECRET_KEY` and expects a `venv/` at the repo root.

---

## Known-broken state

See `status.md` for the itemized tracker. The headline items:

| Area | Issue |
|---|---|
| UI | SPA client routes (`/recipes`, `/history`, `/settings`, `/support`) 404 on a hard reload; `/devices` and `/about` are shadowed by the legacy Jinja pages. See `status.md` 3.13 and decision D2. |
| Build | ✅ `app/static/react/` is built by CI and by the Dockerfile; gitignored. |
| CI | ✅ matrix 3.9–3.11 on Intel macOS / Ubuntu / Windows; all 4 lint gates clean. **Not yet observed on GitHub** — the workflows are unpushed. |
| Tests | ✅ 32 passed, 1 skipped (Windows-only pre-1970 boundary). |

Phase 0 (unblock) and Phase 1 (correctness) are **done** — see `status.md`.
The boot crash, the recipe-step data loss, the empty brew history, the
session-type mismatch, the blocking `git fetch`, the blank-page asset 404
and the missing build artifact are fixed and covered by
`tests/functional/test_api_*.py` plus the CI lint gates.

---

## Invariants

1. Device-facing `/API/*` contracts are frozen (real hardware calls them).
2. The legacy Jinja UI stays live until the SPA is verified — it is the fallback for a user with a broken UI.
3. `recipe_parser.py:sync_recipe()` **owns** recipe archiving. `routes_frontend.py:533` (`/sync_recipe`) is the working implementation. Reuse it; don't reimplement.
4. Socket.IO event names include the `|<uid>` suffix.
5. Session files are written incrementally while brewing; don't introduce buffering.
6. `config.yaml` holds device aliases and is rewritten in place by `/api/devices`.
7. Don't introduce a second source of truth. If you add one, migrate and delete the old one in the same change.
8. Every fix ships with a way to observe it. The gap between "code written" and "verified working" is the entire remaining project on this codebase.
9. `app/static/react/` is a **build artifact**. Do not commit it and do not ship a stale copy — CI and the Dockerfile build it.
