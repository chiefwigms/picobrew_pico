# Handoff — PicoBrew Pico Modernization

**Date:** 2026-12-02
**Read this first, then `status.md` (what to do) and `REVIEW.md` (why).**

---

## TL;DR

You are picking up an **in-flight modernization of a working homebrew server**. The code is ~60% written but the app **does not currently start** and the new UI **cannot load its own JavaScript**. There is also a **silent data-loss bug** in the recipe-edit path.

Your first goal is not a feature — it is to make the thing bootable and observable so the rest can be verified.

---

## 1. What this system does

A Raspberry Pi server that controls PicoBrew homebrewing hardware:

- **Brewers:** PicoBrew S/C/Pro, Zymatic, ZSeries
- **Chambers:** PicoFerm (fermentation), PicoStill (distillation)
- **Hydrometers:** Tilt, iSpindel (Bluetooth)

Devices poll REST endpoints under `/API/*`; the browser dashboard gets live telemetry over Socket.IO. Sessions and recipes are JSON files on disk; device aliases live in `config.yaml`.

**Who uses it:** a home brewer on their LAN, running the Pi headless with an access point. The Pi is often the only way to control the hardware.

---

## 2. Repo map

```
server.py                     entry point (python server.py [host] [port])
app/__init__.py               create_app() — the factory. START HERE.
app/main/
  config.py                   MachineType / SessionType enums, path helpers
  model.py                    Session classes, location vocabularies, DB write path
  db.py                       SQLite schema (NEW, untracked)
  routes_api.py               NEW REST API for the SPA (untracked)
  routes_frontend.py          Legacy Jinja UI + /sync_recipe + session control
  routes_pico_api.py          ...and _zymatic_, _zseries_, _picoferm_, _picostill_,
  routes_iSpindel_api.py        _iSpindel_, _tilt_ — the device-facing /API/* routes
  routes_devices.py           Legacy device routes
  routes_server.py            Legacy server/setup/logs routes
  routes_support.py           Support pages
  session_parser.py           Session load/parse, in-memory session registries
  recipe_parser.py            Recipe models, update_recipe, sync_recipe
  recipe_import.py            Picopak/RFID import
  still_polling.py            Background still polling thread
  tilt.py                     Background Tilt BLE scanner
frontend/                     React 18 + Vite SPA (NEW, untracked)
  src/pages/                  Dashboard, Recipes, History, Devices, Settings, About, Support
  src/components/             layout/, dashboard/, recipe/, recipes/, common/
  src/hooks/                  useSessions, useSocket, useNotifications
  src/services/               api.js, socket.js
app/templates/, app/static/js/   LEGACY Jinja UI + vanilla JS
app/recipes/, app/sessions/   Data (gitignored except .gitkeep)
scripts/migrate_*.py          Data → SQLite migration (NEW, untracked)
scripts/setup_service.sh      systemd install helper (NEW)
```

**Reading order for a newcomer:** `app/__init__.py` → `app/main/config.py` → `app/main/routes_api.py` → `app/main/routes_frontend.py` → `frontend/src/services/api.js`.

---

## 3. The three things that will bite you first

> Phase 1 is done: the boot crash, the recipe-step data loss, the empty brew
> history, the session-type mismatch and the blocking `git fetch` are all fixed
> and covered by `tests/functional/test_api_*.py`. What is left is the UI
> itself — it still cannot load its own JavaScript.

### 3.1 ~~The app does not start~~ — fixed

```
app/__init__.py:66   init_db()    ← outside any app context
app/main/db.py:8     base_path()  ← current_app.config['BASE_PATH']
app/main/config.py:38              ← RuntimeError: Working outside of application context
```

`init_db()` needs `BASE_PATH`, which is resolved through the `current_app` proxy — but it is called *before* the `with app.app_context():` block at `app/__init__.py:83`.

**One-line fix:** move `init_db()` inside that block. Until you do, `pytest` dies at collection (6 errors) and nothing can be verified.

### 3.2 The SPA's assets 404 — **still open**

`routes_frontend.py:35` serves `app/static/react/index.html`, but Vite emits absolute `/assets/...` URLs and Flask only serves `/static/<path>`. Every JS/CSS/manifest request 404s → blank page.

**Fix:** `base: '/static/react/'` in `frontend/vite.config.js`, then rebuild.

Also note `app/static/react/` is **untracked** and no Dockerfile/CI step builds it — a fresh clone has no UI at all.

### 3.3 ~~Recipe edits silently destroy steps~~ 🔴 — fixed

`update_recipe` now only rebuilds the steps when the payload carries them, and
derives the archive state from the payload so the file actually moves. The
legacy `/sync_recipe` endpoint still works and shares the same `sync_recipe()`
primitive.

---

## 4. Invariants — do not break these

These hold on `master` and are relied on by real hardware. A change that breaks one is a regression, not a refactor.

1. **Device-facing `/API/*` contracts are frozen.** Pico, Zymatic, and ZSeries firmware on real devices calls these endpoints with specific names, shapes, and status codes. `routes_pico_api.py`, `routes_zymatic_api.py`, `routes_zseries_api.py` — do not rename, reorder, or change response shapes without a device to test against.
2. **The legacy Jinja UI is still live.** `/pico_recipes`, `/zseries_recipes`, `/brew_history`, `/setup`, `/devices`, `/support/*` all still work on `master` and are the only thing a user with a broken SPA has. The new `/api/*` routes sit *alongside* them; they do not replace them.
3. **`/sync_recipe` (`routes_frontend.py:533`) is the working archive implementation.** It toggles `is_archived` then calls `recipe.sync_recipe()` (`recipe_parser.py:339`/`:192`/`:68`), which renames the file between `active/` and `archive/`. The new React path reimplements this wrong. **Reuse it; don't fork it.**
4. **Socket.IO event names carry a `|<uid>` suffix** — `'brew_session_update|{uid}'`. The legacy JS subscribes with the suffix (`app/static/js/brew_graph_socketio.js:12`). Socket.IO matches event names exactly, so the suffix is part of the contract.
5. **Session files are written incrementally while brewing** (streaming, not buffered) and are only closed + archived on session end. Don't introduce buffering.
6. **`config.yaml` holds device aliases** and is rewritten in place by `routes_api.py` (`POST/PUT/DELETE /api/devices`). `config.yaml` is gitignored and auto-created from `config.example.yaml`.
7. **`app/recipes/` and `app/sessions/` contents are gitignored** except `.gitkeep`. Don't `git add -f` them.
8. **The Pico OLED image is a 128×64 monochrome bitmap** produced by thresholding + inverting a user image on an HTML5 canvas. Format matters more than pixels.

---

## 5. Traps

| Trap | Why it hurts |
|---|---|
| **The editor reformats whole files on save** | `edit`/`write` on a Python file runs a black-style formatter over the *entire* file — a one-line change comes back as a 250-line diff. Apply source patches with a script that does exact string replacement and asserts the anchor, and keep the edit tool for docs. |
| **`git -C <repo>`, not `cd <repo>; git`** | The shell form breaks on Windows and on paths containing spaces, and it made `/about` raise `500`. Use the `git()` helper in `routes_server.py`. |
| `pytest -q` | `server.py:9` parses `sys.argv` and `sys.exit()`s unless argv length is 1 or 3. **Run plain `pytest`.** Any flag kills collection. |
| `pytest` needs `mock` | `tests/unit/test_recipe_import.py:4` imports the PyPI `mock` backport, not `unittest.mock`. `requirements.txt` dropped it → CI now fails there. |
| `tests/functional/test_index.py:3` | Calls `create_app()` at **module import time** — a `create_app` crash becomes a *collection* error, not a test failure. |
| Local env ≠ `requirements.txt` | Installed: Flask 3.1.3, Werkzeug 3.1.8, webargs 8.7.1, ruamel.yaml 0.19.1. Pinned: Flask 3.0.0, Werkzeug 3.0.1, webargs 9.2.0, ruamel.yaml 0.18.6. `webargs` 9.x removed deprecated `use_args` patterns — behaviour differs. |
| `routes_api.py:632-633` | `secure_filename` and `platform` are imported at the **bottom** of the file. Works at call time, but confusing — move them up if you touch that file. |
| `db.py` uses bare `except:` | Seven occurrences (`:155, :182, :187, :207, :231, :249, :362`) swallow JSON decode errors and return raw strings as settings values. |
| `CORS_ORIGINS` defaults to `'*'` | `app/__init__.py:29`. Combined with no auth on `/api/system/*`, any web page the user visits can reboot their Pi. Not a regression, but a live footgun. |
| `api_system_about` runs `git fetch` | `routes_api.py:433` — blocks on an offline Pi. |
| `.github/backup juba files/` | 125 MB / 429 files, untracked duplicate of the whole repo. One `git add .` and it is in history forever. |

---

## 6. How to verify (Windows, this machine)

```powershell
# Boot check (currently FAILS with RuntimeError — that is 3.1)
python -c "from app import create_app; create_app('config.test.yaml'); print('OK')"

# Tests — note: plain `pytest`, no flags (see Traps)
python -m pytest

# CI's exact lint gates
python -m flake8 ./app --count --select=E9,F63,F7,F82 --show-source --statistics
python -m flake8 ./app --count --select=W291,W293 --show-source --statistics
python -m flake8 ./app --count --select=E20,E211,E22,E224,E225,E226,E227,E228,E231,E241,E251,E27 --show-source --statistics
python -m flake8 ./app --count --select=W391,E301,E302,E303,E304,E309 --show-source --statistics

# Frontend build (works today — 1602 modules, ~3s)
cd frontend; npm run build

# Compare against master in a throwaway worktree (no risk to your working tree)
git worktree add --detach C:\Temp\baseline_head HEAD
```

On the Pi: `python3 server.py` and watch `journalctl -u brewpi.service -f`.

---

## 6a. New test files

| File | Covers |
|---|---|
| `tests/functional/test_api_recipes.py` | steps preservation, archive/un-archive, legacy `/sync_recipe` |
| `tests/functional/test_api_sessions.py` | brew history filter, session-type casing, error codes |
| `tests/functional/test_api_system.py` | `/api/system/about` non-blocking, `/about` renders |

They create and clean up their own fixtures and do not depend on locally
installed recipes.

`tests/unit/test_session_parser.py::test_epoch_millis_converter` is
**skipped on Windows** (converting epoch 0 to local time raises `OSError`
inside `dateutil.tz.tzlocal()` — Windows `time.localtime()` cannot represent
pre-1970 timestamps). It is pre-existing and passes on Linux; a post-1970
conversion is asserted on every platform.

---

## 7. Where to start

**Do these first, in this order** (details and per-item verification in `status.md` Phase 0):

Phase 0 and Phase 1 are **done** — `python -m pytest` is green (32 passed,
1 skipped) and all four lint gates report 0. The next work is Phase 2
(feature parity gaps) and Phase 3 (verification) in `status.md`.

The highest-value remaining items:

1. **2.1** — the Pico step-location dropdown offers `Boil`/`Hop`/`Cool`,
   which are invalid for Pico (`model.py:10-38`). Recipes are created and
   then silently unparseable.
2. **3.13** — the SPA's own client routes 404 on a hard reload
   (`/recipes`, `/history`, `/settings`, `/support`); `/devices` and
   `/about` are shadowed by the legacy Jinja pages. Needs a catch-all that
   does not swallow the device-facing `/Vendors/` and `/firmware/` URLs.
3. **2.3 / 2.4 / 2.5** — Zymatic and ZSeries recipe creation returns 501;
   ZSeries needs an integer recipe ID; the "All Recipes" tab only fetches Pico.
4. **D1 / D2** — pick one source of truth for recipes/devices, and decide
   whether the legacy Jinja UI is retired.

---

## 8. Open questions for the project owner

These need a human decision; do not guess:

1. **JSON files or SQLite as the source of truth for recipes and devices?** Today there are three stores and the DB's `recipes`/`devices`/`settings` tables are written by a migration script but **never read by the app**. Either wire them up or drop them.
2. **Is the legacy Jinja UI being retired?** If yes, say when — it changes how much parity work is worth doing.
3. **Does `/api/*` need authentication?** `POST /api/system/shutdown` and `/api/system/setup` (which edits `wpa_supplicant.conf` / `hostapd.conf` and reboots) are open to any origin.
4. **Should `app/static/react/` be committed, or built in CI/Docker?** Nothing builds it today.
5. **Is the SD-card swap to Bookworm still planned?** `MIGRATION_RUNBOOK.md` covers it; it's physical work, not code.

---

## 9. Document hygiene

| Doc | State |
|---|---|
| `REVIEW.md` | Accurate as of 2026-12-02. **Update it as you fix things** — it is the record of what was broken and why. |
| `status.md` | Living tracker. Check items off as you verify them; add newly discovered work. |
| `handoff.md` | This file. Update when the next person picks it up. |
| `UPGRADE_PLAN.md` | The original plan. §4.3.2's step vocabulary (`Heat 1`, `Hop 1-4`) does **not** match the code (`model.py:10-28`) — code is authoritative. Lines 269-274 have a paragraph spliced mid-sentence. |
| `ARCHITECTURE.md` | **Stale** — describes `master` ("Frontend: Vanilla JS", "Data: JSON files"). Rewrite for the React + SQLite target. |
| `MIGRATION_RUNBOOK.md` | OS/hardware migration only (Raspbian → Bookworm). Accurate. |
| `AGENTS.md` | Says "tested 3.7–3.11" — no longer true. |
| `frontend/SPEC.md` | The frontend design spec. Its API section (§"API Integration") references endpoints that **do not exist** (`/api/active_sessions`, `/api/brew_history`); the real ones are `/api/sessions/active/<type>` and `/api/sessions/<type>`. |

---

## 10. Ground rules for this codebase

- **Do not** remove or rename the legacy `/API/*` device routes or the legacy Jinja pages while the SPA is unverified.
- **Do not** add a second source of truth. If you introduce one, migrate the old one and delete it in the same change.
- **Do not** "fix" a device-facing response shape without hardware to test against. Note it as unverified instead.
- **Prefer reusing the existing owner of a behaviour** — e.g. `sync_recipe()` owns archiving; `routes_frontend.py:533` owns the archive endpoint. Extend there rather than reimplementing.
- **Every fix ships with a way to observe it.** The gap between "code written" and "verified working" is the entire remaining problem on this project.
