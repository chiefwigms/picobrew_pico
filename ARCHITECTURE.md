# Architecture

## Overview

A Flask + Flask-SocketIO web server that controls homebrewing hardware (PicoBrew, Zymatic, ZSeries, PicoStill, fermentation devices). Devices communicate via REST APIs; the browser dashboard uses WebSockets for live session updates.

## Tech Stack

- **Web**: Flask 2.2, Flask-SocketIO 5.3, eventlet (async WebSocket support)
- **Templating**: Jinja2 (HTML pages served by Flask)
- **Data**: JSON files for recipes/sessions, ruamel.yaml for config
- **Frontend**: Vanilla JS, Chart.js for live graphing

## Startup Flow

```
server.py (entry point)
  └─> app/__init__.py:create_app()
        ├─ Creates Flask app + CORS + SocketIO
        ├─ Registers `main` blueprint (all routes)
        ├─ Loads config.yaml (auto-created from config.example.yaml if missing)
        ├─ Creates data directories (recipes/ & sessions/ with all subdirs)
        ├─ Calls restore_active_sessions() — restores in-memory session state from session files
        ├─ Calls initialize_data() — loads recipe lists + active session data
        └─ Optionally starts Tilt monitoring thread (config: tilt_monitoring=true)
```

## Application Factory

`app/__init__.py:create_app()` is the central initialization point. All session/model imports happen after `socketio.init_app()` due to Flask's lazy loading. Config values are stored in `app.config`:
- `BASE_PATH` = repo root
- `RECIPES_PATH` = `BASE_PATH/app/recipes`
- `SESSIONS_PATH` = `BASE_PATH/app/sessions`
- `FIRMWARE_PATH` = `BASE_PATH/app/firmware`

## Route Modules

All routes registered on the `main` Blueprint. Import at bottom of `app/main/__init__.py`:

| File | Responsibility |
|---|---|
| `routes_frontend.py` | Browser UI pages (index, recipe management, session history) |
| `routes_devices.py` | Device registration, aliasing, config |
| `routes_server.py` | Server config page |
| `routes_support.py` | Support/documentation pages |
| `routes_pico_api.py` | Pico S/C/Pro device REST API |
| `routes_zymatic_api.py` | Zymatic device REST API |
| `routes_zseries_api.py` | ZSeries device REST API |
| `routes_picoferm_api.py` | PicoFerm fermentation REST API |
| `routes_picostill_api.py` | PicoStill distillation REST API |
| `routes_iSpindel_api.py` | iSpindel hydrometer REST API |
| `routes_tilt_api.py` | Tilt hydrometer REST API |

## Session Model

In-memory session state in `app/main/session_parser.py`:
```python
active_brew_sessions    # {uid: PicoBrewSession, ...}
active_ferm_sessions    # {uid: PicoFermSession, ...}
active_still_sessions    # {uid: PicoStillSession, ...}
active_iSpindel_sessions # {uid: iSpindelSession, ...}
active_tilt_sessions     # {uid: TiltSession, ...}
```

On startup, `restore_active_sessions()` scans session directories and repopulates in-memory state.

Session files are JSON, written incrementally during brewing (streaming write, not buffered). On session complete, file is closed and moved to `archive/` subdir.

## WebSocket / Live Updates

`app/__init__.py` exports a shared `socketio` instance. API routes call `socketio.emit('brew_session_update|{uid}', data)` to push live graph data to the browser. The browser JavaScript listens on the SocketIO channel to update Chart.js graphs in real-time.

## Recipe Data Model

Three recipe parsers in `app/main/recipe_parser.py`:
- `PicoBrewRecipe` — Pico S/C/Pro JSON format
- `ZymaticRecipe` — Zymatic JSON format
- `ZSeriesRecipe` — ZSeries JSON format

Recipes stored as `.json` files under `app/recipes/{pico,zymatic,zseries}/` (active) or `.../archive/` (synced/archived). File glob pattern: `[!._]*.json` (excludes hidden/dotfiles).

## Machine Types

Defined in `app/main/config.py: MachineType` enum:
- `PICOBREW`, `PICOBREW_C`, `PICOBREW_C_ALT` — Pico S/C/Pro variants
- `ZYMATIC` — Zymatic
- `ZSERIES` — ZSeries
- `PICOFERM` — fermentation chamber
- `PICOSTILL` — still
- `ISPINDEL`, `TILT` — hydrometer integrations

## Data Directory Structure

```
app/recipes/
  pico/        (active)    archive/
  zymatic/     (active)    archive/
  zseries/     (active)    archive/

app/sessions/
  brew/        (active)    archive/
  ferm/        (active)    archive/
  still/       (active)    archive/
  iSpindel/    (active)    archive/
  tilt/        (active)    archive/
```

All subdirs auto-created by `create_app()` if missing.

## Tilt Background Thread

When `config.yaml` has `tilt_monitoring: true`, `app/__init__.py:create_app()` starts a daemon thread running `app/main/tilt.py`. This thread polls Bluetooth for Tilt hydrometer data and updates `active_tilt_sessions` in real-time.

## Configuration

`config.yaml` (gitignored, auto-created from `config.example.yaml`) contains:
- `aliases` — device UID → human-readable name mappings per machine type
- `tilt_monitoring` — enable Tilt Bluetooth polling
- `tilt_monitoring_interval` — polling interval in seconds

## Frontend Templating

`app/main/frontend_common.py` provides `render_template_with_defaults()` which wraps Flask's `render_template` with common context (active sessions, recipes, etc.) so templates don't need to fetch this data themselves.

## Testing

- `test_server.py` at repo root provides the `app` fixture (from `create_app()`) for functional tests
- `tests/unit/` — unit tests (session_parser, recipe_import)
- `tests/functional/` — integration tests (API endpoints, page loading)
- Run with `pytest`

## Lint

CI runs 4 separate flake8 invocations with distinct rule sets plus a summary pass:
```
flake8 ./app --count --select=E9,F63,F7,F82
flake8 ./app --count --select=W291,W293
flake8 ./app --count --select=E20,E211,E22,E224,E225,E226,E227,E228,E231,E241,E251,E27
flake8 ./app --count --select=W391,E301,E302,E303,E304,E309
flake8 ./app --count --exit-zero --exclude="*/__init__.py/*" --max-complexity=10 --max-line-length=127
```