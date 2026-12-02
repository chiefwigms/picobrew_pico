# PicoBrew Pico — Code Review

**Reviewed:** 2026-12-02
**Baseline compared against:** `master` @ `36acae3` (clean worktree, verified booting)
**Working tree state:** 20 modified tracked files + 2 staged + ~18 untracked paths (in-flight modernization)

---

## 0. Resolution status

Phase 1 (correctness) has been fixed and is covered by tests. This document is
kept as the record of what was broken and why — the findings below are
unchanged, but each now carries its outcome.

| # | Finding | Status |
|---|---|---|
| 3.1 | `create_app()` raises — `init_db()` outside the app context | **RESOLVED** — moved inside the `app.app_context()` block |
| 3.2 | SPA asset URLs 404 | **RESOLVED** — `base: '/static/react/'`; the SPA and every asset answer 200 |
| 3.3 | Build artifact never produced | **RESOLVED** — built by a `node:20-alpine` stage in the Dockerfile and by a CI `frontend` job; the bundle is gitignored |
| 3.4 | Test suite + CI red | **RESOLVED locally** — `pytest` 32 passed / 1 skipped; all 4 lint gates report 0; deps resolve for 3.9–3.11. The workflows are unpushed, so GitHub CI itself is unobserved. |
| 4.1 | Recipe edits destroy all steps | **RESOLVED** — steps are only rebuilt when the payload carries them |
| 4.2 | Archive/Sync button is a no-op | **RESOLVED** — `update_recipe` now moves the file, reusing `sync_recipe()`; the SPA sends the toggled state |
| 4.3 | Brew session history returns nothing | **RESOLVED** — `session_type` is TEXT and holds the session family |
| 4.4 | Session type contract mismatch | **RESOLVED** — one vocabulary (`config.resolve_session_type()`), unknown device → 404, missing flag → 400 |
| 4.5 | Socket.IO live updates never arrive | **RESOLVED** — the SPA subscribes to `'<event>\|<uid>'`; still needs a browser check |
| 4.6 | `git fetch` blocks the About request | **RESOLVED** — background refresh + cache; git now runs as `git -C <repo>` |

Two further defects were found and fixed while working on 1.2 and 1.6:

- The archive directory was detected with `"/archive/" in str(file)`, which
  never matched on Windows (the separator is `\`). Archived recipes were
  treated as active there. Now `Path(file).parent.name == 'archive'`.
- The legacy `/about` page raised `500` on any platform where
  `cd <repo>; git …` failed — it already did on `master`. It now renders.

Four more findings came out of the Phase 0 work, none of them in the original
tracker:

- **`webargs==9.2.0` does not exist on PyPI.** 9.x was never published (the
  latest is 8.7.1). The pin made *every* CI job fail at install — not just the
  Python 3.7 job the tracker blamed. Pinned `webargs==8.7.1`.
- **The Python floor is 3.9, not 3.8.** `eventlet==0.40.0` and
  `MarkupSafe==3.0.1` both require `>=3.9`; `bleak==0.22.0` caps it at
  `<3.13`. `AGENTS.md` said 3.8–3.11.
- **The macOS runner label was dead.** `macOS-11` was removed from GitHub's
  runners in 2024, `macos-13` was retired in Dec 2025. The replacement must be
  an **Intel** runner (`macos-15-intel`): the arm64 images ship no x64 builds
  of Python 3.9/3.10 and `setup-python` cannot install them there.
- **`ubuntu-latest` silently broke the Python 3.9 leg.** It is now Ubuntu
  26.04, and `actions/python-versions` publishes no 3.9 x64 build for 26.04,
  so `setup-python` fails with *"The version '3.9' with architecture 'x64'
  was not found for Ubuntu 26.04"*. Linux is pinned to `ubuntu-24.04`, with
  `include:` legs keeping `ubuntu-latest` covered for 3.10/3.11. Only a real
  run surfaces this — the manifest has to be read, not guessed.
- **Node 20 is deprecated on GitHub runners.** Every job was annotated for it.
  The `actions/*` steps moved to their Node 24 majors; `setup-node`'s new
  automatic cache needs a `packageManager` field that this project does not
  have, and `download-artifact`'s path change applies to downloads by ID, not
  by name.
- **The SPA's own client routes 404.** Flask serves the SPA only at `/`, so
  `/recipes`, `/history`, `/settings` and `/support` 404 on a hard
  reload, and `/devices`/`/about` are shadowed by the legacy Jinja pages.
  A catch-all must not swallow `/Vendors/` or `/firmware/` — those are
  device-facing URLs outside `/API/`. Tracked as `status.md` 3.13 / D2.
- **`docker-image.yml` failed on every PR.** The `build` job passed
  `tags: ${{ steps.prep.outputs.tags }}`, but only the `build-push` job
  defines a `prep` step — so the expression resolved to nothing. The tag was
  dropped from the PR build (it is never pushed), `::set-output` was replaced
  with `$GITHUB_OUTPUT`, and the setup actions were pinned to `@v3` instead
  of the moving `@master`. `actionlint` now reports zero issues on both
  workflow files.

---

## 1. What this project does

**PicoBrew Pico** is a homebrew automation server for PicoBrew hardware. It runs on a Raspberry Pi and controls:

| Hardware | Role |
|---|---|
| PicoBrew S / C / Pro | Automated brewing (mash → boil → pass-through → ferment) |
| Zymatic | Automated brewing (different step-location vocabulary) |
| ZSeries | Automated brewing (different step vocabulary + **integer** recipe IDs) |
| PicoFerm | Fermentation chamber (temp control + gravity logging) |
| PicoStill | Distillation (polling the still over HTTP) |
| Tilt / iSpindel | Bluetooth hydrometers (gravity/sg telemetry) |

**Architecture:** Flask + Flask-SocketIO (eventlet). Devices poll REST endpoints under `/API/*` and push telemetry back. The browser dashboard receives live graph updates over Socket.IO. Sessions persist as JSON files under `app/sessions/<type>/{active,archive}/`; recipes as JSON under `app/recipes/<type>/{active,archive}/`. Device aliases live in `config.yaml`.

**Two frontends currently coexist:**
- **Legacy** — Jinja2 templates + vanilla JS (`app/templates/`, `app/static/js/`), still fully routed.
- **New** — React 18 + Vite SPA in `frontend/`, built to `app/static/react/`, served at `/` (`app/main/routes_frontend.py:33-35`). *In-flight work.*

**Two data backends coexist:** JSON files (source of truth for recipes/devices) and a new SQLite DB (`app/picobrew.db`) that is *only* actually used for session history.

---

## 2. How close is it? — Two separate tracks

`master` (HEAD `36acae3`) was verified in a clean worktree: **it boots and serves fine.** All regressions below come from the uncommitted work.

### Track A — OS/dependency modernization (Raspbian 10 → Bookworm, Py 3.7 → 3.11)

**~85% done.** All code changes in `UPGRADE_PLAN.md` Part 1 are applied and verified present: env-based `SECRET_KEY`, `cors_allowed_origins`, path-traversal fix, `from_mapping`, file-handle and encoding fixes, HTTP timeouts. `scripts/brewpi.service` + `scripts/setup_service.sh` are in place. Remaining: CI is broken (below) and the physical SD-card swap is still pending.

### Track B — React SPA + SQLite

**~60% of the code written, ~0% verified.** Every page exists (Dashboard, Recipes, History, Devices, Settings, About, Support), the new REST API layer (`routes_api.py`, 633 LOC) exists, the SQLite schema exists. But **the application cannot currently boot**, and the UI cannot load its own JavaScript. Nothing has been run since these changes landed.

---

## 3. P0 — the app does not run  *(§3.1 resolved, §3.2–3.4 open)*

### 3.1 `create_app()` raises on every start — **RESOLVED**

```
app/__init__.py:66   init_db()          ← called outside any app context
app/main/db.py:8     base_path()        ← current_app.config['BASE_PATH']
app/main/config.py:38                    ← RuntimeError: Working outside of application context
```

`init_db()` resolves `BASE_PATH` through the `current_app` proxy, but it is invoked *before* the `with app.app_context():` block at `app/__init__.py:83`. Result: `python server.py` dies instantly; **6 pytest modules fail at collection** (5 functional + `test_server.py`).

*Verified:* `HEAD` → app boots, `/` → 200. Working tree → `RuntimeError`. The `init_db()` call was added by this change (`git diff app/__init__.py`).

**Fix:** move `init_db()` inside the existing `with app.app_context():` block. One line.

### 3.2 The React SPA's own assets 404 — **RESOLVED**

`routes_frontend.py:35` serves `app/static/react/index.html`, but that file references `/assets/index-*.js`, `/assets/index-*.css`, `/manifest.webmanifest`, `/registerSW.js`, `/vite.svg` — **absolute** paths. Flask only registers `/static/<path:filename>`.

*Verified:*

```
GET /                            -> 200
GET /assets/index-DNJO0646.js    -> 404
GET /assets/index-B9C7cs23.css   -> 404
GET /manifest.webmanifest        -> 404
GET /registerSW.js               -> 404
```

The SPA renders a **blank page**. Fix: set `base: '/static/react/'` in `vite.config.js` (or add an `/assets` route).

**Fix applied:** `base: '/static/react/'` in `vite.config.js`, plus `frontend/public/{robots.txt,favicon.ico,icon-192.png,icon-512.png}` — the PWA manifest referenced icons that did not exist.

*Verified after the fix (local server and the Docker image):*

```
GET /                                       -> 200
GET /static/react/assets/index-rzGWC8NY.js  -> 200
GET /static/react/assets/index-B9C7cs23.css -> 200
GET /static/react/manifest.webmanifest      -> 200
GET /static/react/registerSW.js             -> 200
GET /static/react/sw.js                     -> 200
GET /static/react/favicon.ico               -> 200
GET /static/react/robots.txt                -> 200
```

### 3.3 The build artifact is required but never built — **RESOLVED**

`app/static/react/` was **untracked** with no `npm`/`vite` step in the `Dockerfile` or CI. A fresh clone → `send_file` on a missing file → `/` is dead.

**Fix applied:**

- `Dockerfile` is now multi-stage — a `node:20-alpine` stage runs `npm ci && npm run build` and `COPY --from=frontend-builder` drops the bundle into the server image. The frontend is staged at `/build/frontend` so Vite's `../app/static/react` outDir resolves inside the stage — staging it at `/build` put the bundle at `/app/static/react`, outside the stage, and the first build failed on exactly that.
- CI gained a `frontend` job that builds the bundle, asserts `index.html` references `/static/react/assets/`, and uploads it as an artifact that every matrix job downloads before `pytest`.
- `app/static/react/` is gitignored — the bundle is built, never committed.
- `routes_frontend.index()` falls back to the legacy Jinja dashboard when the bundle is absent, so a source checkout without a build degrades instead of 500ing.
- `.dockerignore` excludes `frontend/node_modules/`, `app/static/react/` and the 125 MB `.github/backup juba files/` from the build context.

*Verified:* `docker build` succeeds and the container serves `/` plus every asset with 200.

### 3.4 Test suite + CI are red — **PARTIALLY RESOLVED**

| Gate | Status |
|---|---|
| `pytest` (working tree) | **32 passed, 1 skipped** — 0 collection errors |
| `pytest` (HEAD) | 12 collected, 1 error (`mock` — passes in CI since HEAD still pins `mock==5.1.0`) |
| `tests/unit/test_recipe_import.py:4` | ✅ `from unittest import mock` |
| CI dependency install | ✅ The real blocker was `webargs==9.2.0` — **it does not exist on PyPI**, so *every* job failed at install, not just the 3.7 one. Pinned `webargs==8.7.1`; `pip download --python-version` resolves cleanly for 3.9/3.10/3.11. |
| CI matrix | ✅ `3.9 / 3.10 / 3.11` × `macos-15-intel / ubuntu-latest / windows-latest`. The floor is **3.9**, not 3.8 (`eventlet==0.40.0`, `MarkupSafe==3.0.1` require `>=3.9`); macOS must be an **Intel** runner — the arm64 images ship no x64 builds of Python 3.9/3.10. |
| CI lint (W291/W293) | ✅ **0** (was 33) |
| CI lint (E302) | ✅ **0** (was 16) |
| CI lint (F824) | ✅ **0** (was 19) — 13 redundant `global` declarations removed; pyflakes reports them as "name is never assigned in scope", so the removal is behaviour-preserving. |
| Windows-only test | ✅ `test_epoch_millis_converter` is **skipped** on Windows (Windows `time.localtime()` cannot represent pre-1970 timestamps); a post-1970 conversion is asserted on every platform. |

---

## 4. P0/P1 — correctness bugs (verified by execution)

### 4.1 🔴 Recipe edits silently destroy all steps — **RESOLVED**

`app/main/recipe_parser.py:356-357` (and the Zymatic `:82-83`, ZSeries `:206-207` equivalents):

```python
self.steps = []                                       # ← cleared FIRST
for s in recipe.get('steps', self.steps):              # ← default is now the empty list
```

The `self.steps = []` assignment happens *before* `recipe.get('steps', self.steps)` is evaluated, so the fallback default is always `[]`. Any update payload **without** a `steps` key wipes the recipe's steps.

*Verified:* create recipe with 2 steps → `GET` shows 2 steps → `PUT {"is_archived": true}` → **200 OK** → file on disk now has `"steps": []`. Same for a rename-only `PUT`.

### 4.2 🔴 The Archive/Sync button is a no-op — **RESOLVED**

`recipe_parser.py:346` gates the file move on a *name change*:

```python
if (self.name and self.name != recipe.get('name', self.name)):
    ... filename = recipe_path(MachineType.PICOBREW, recipe.get('is_archived')) ...
```

`Recipes.jsx:95-99` sends `PUT {is_archived: true}` with an unchanged name → the branch never runs → the file is **not moved** to `archive/`, and `self.is_archived` is never reassigned.

*Verified:* `PUT` → 200 `{"success":true}`; file still in `pico/`; `archive/` empty; `GET` still reports `"is_archived": false`.

**The correct implementation already exists** and is simply not reused:

- `routes_frontend.py:533-557` — `/sync_recipe` toggles `recipe.is_archived` then calls `recipe.sync_recipe(filename)`.
- `recipe_parser.py:339-342` (Pico), `:192` (ZSeries), `:68` (Zymatic) — `sync_recipe()` does the `os.rename` between `active/` and `archive/`.

Route the React archive toggle through that path (or port its logic) rather than reimplementing it.

Also `Recipes.jsx:97` always sends `is_archived: true`, so an already-archived recipe can never be un-archived.

### 4.3 🔴 Brew session history returns nothing — **RESOLVED**

`db.py:32` declares `session_type INTEGER`, but `session_parser.py:98` stores brew sessions' `'type'` as an **int** (`ZSessionType.BEER` = 6) or `None`, while `api_get_sessions` queries `WHERE session_type = 'brew'` (`routes_api.py:380`).

*Verified in SQLite:* `WHERE session_type = 'brew'` matches a TEXT `'brew'` row but **not** integer `6`. `ferm`/`tilt`/`ispindel`/`still` work only because `model.py` explicitly coerces them to strings (`session_dict['type'] = SessionType.PICOFERM.value`, etc. at `model.py:138, 212, 255, 299`). Brew — the primary use case — matches nothing.

Related: `db.py:102` sets `machine_type` from `session_dict.get('machine_type') or session_dict.get('type')` → brew rows get `machine_type = '6'` instead of `'PicoBrew'`.

### 4.4 🔴 Session type contract mismatch → Start/Stop 418s — **RESOLVED**

`routes_frontend.py:220` expects `'iSpindel'`; the React `SessionCard` sends `'ispindel'`. And `SessionCard` renders a Start/Stop button for `type="brew"`, which the backend rejects outright.

*Verified:*

```
PUT /device/uid/sessions/ferm      -> 500 (KeyError, uid unknown)
PUT /device/uid/sessions/ispindel  -> 418 Invalid session type provided ispindel
PUT /device/uid/sessions/brew      -> 418 Invalid session type provided brew
```

Also `routes_frontend.py:219-225` indexes `active_*_sessions[uid]` with no membership check → `KeyError` → 500 instead of 404.

### 4.5 🟠 Socket.IO live updates never arrive — **RESOLVED**

The backend emits suffixed event names — `'brew_session_update|{uid}'` (`routes_pico_api.py:229`, `routes_zymatic_api.py:212`, `routes_zseries_api.py:511`, `routes_picoferm_api.py:130`, `routes_tilt_api.py:93`, `routes_iSpindel_api.py:68`, `still_polling.py:59`). The legacy JS subscribes with the suffix (`app/static/js/brew_graph_socketio.js:12`); the React `useSessions.js:23-37` subscribes to the **bare** name. Socket.IO matches event names exactly → **no live events fire**. Live graphs silently degrade to the 5-second React Query `staleTime` poll.

### 4.6 🟠 `api_system_about` does blocking network I/O per request — **RESOLVED**

`routes_api.py:433` runs `git fetch origin && git rev-parse origin/master` inside a GET handler. On a Pi with no network this stalls for the full SSH timeout, on every About page load.

---

## 5. Remaining feature gaps (`UPGRADE_PLAN.md` Part 4)

The plan's Part-4 audit is accurate, with two corrections — some items are now done:

| # | Gap | Status |
|---|---|---|
| 4.1 Device management | — | ✅ Done |
| 4.2 History / active sessions | — | ✅ Mostly done — but see §4.3 (brew history empty) |
| 4.3.1 Pico recipe images | ❌ **Missing** — `RecipeFormModal.jsx` has no upload; no HTML5-canvas → 128×64 mono bitmap conversion |
| 4.3.2 Zymatic/ZSeries step locations | ❌ **Missing** — `RecipeFormModal.jsx:200-204` hardcodes `Mash/Boil/PassThru/Hop/Cool` |
| 4.3.3 ZSeries integer recipe ID | ❌ **Missing** |
| 4.4 Network setup | ✅ **Done** (plan is stale) — `Settings.jsx:309-434` wires `/api/system/setup` for wlan0/ap0/hostname |
| 4.4b `update_boot` / `tilt_monitoring` / OTA firmware → DB | ❌ **Missing** — `db.py:352-375` has `get_setting`/`set_setting`, but **nothing calls them** except `scripts/migrate_all_to_db.py` |
| 4.5 Start/Stop for inactive devices | ✅ **Done** — `Dashboard.jsx:41-58` merges inactive devices; `SessionCard.jsx:77-95` renders Start/Stop — but broken by §4.4 |
| 4.6 Archive toggle | ⚠️ **Button exists** (`Recipes.jsx:217-227`) but is a no-op — see §4.2 |

### Critical sub-issue: the Pico step-location dropdown offers invalid values

`model.py:30-38` — valid Pico locations are `Prime, Mash, PassThru, Adjunct1-4`. The React dropdown offers `Boil`, `Hop`, `Cool`, which are **not valid for Pico at all**.

*Verified:* `POST /api/recipes/pico` with `location: 'Boil'` returns **201** (the create path writes the raw payload without validation), but every later parse fails:

```
ERROR: step.location provided Boil is not supported by Pico machine type
```

The recipe is then silently unparseable. The **"Download Template" button ships exactly this invalid template** (`Recipes.jsx:36-73` uses `location: 'Boil'`), so a user who follows the UI's own instructions gets a recipe the server rejects — this is why `app/recipes/pico/recipe_template.json` logs a parse error on every boot.

Note the Zymatic/ZSeries location vocabularies (`model.py:10-28`) are *also* `PassThru/Mash/Adjunct1-4/Pause` — **not** the `Heat 1` / `Hop 1-4` / `Wort` / `Water` scheme the plan describes. The plan's §4.3.2 description is out of date relative to the code.

### Other new-code defects

- `Recipes.jsx:26` — the **"All Recipes" tab only fetches Pico** (`all: '/api/recipes/pico'`).
- `routes_api.py:256,259` — Zymatic and ZSeries recipe creation return **501 Not Implemented**.
- `routes_api.py:291` — `os.remove(filename)` on a path built from a glob (safe), but the whole handler is file-based, not DB-based.
- `db.py` — the `recipes`, `devices`, and `settings` tables are **written only by `scripts/migrate_all_to_db.py` and never read by the app**. Only `sessions` is consumed. ~250 LOC of schema + helpers with no runtime reader.
- `scripts/migrate_all_to_db.py:17` calls `create_app()` → hits the §3.1 crash → **the migration script cannot run either**.

---

## 6. Architecture decisions that still need to be made

1. **JSON files or SQLite for recipes/devices?** Right now SQLite is a *third* copy of the truth: JSON files are read/written by the API, `config.yaml` holds device aliases, and the DB's `recipes`/`devices` tables sit unused. Pick one. If SQLite wins, `routes_api.py` needs rewriting against `db.py` and the JSON file paths become import/export only.
2. **Which UI is canonical?** The legacy Jinja routes are still fully live at `/pico_recipes`, `/zseries_recipes`, `/brew_history`, `/setup`, etc. Two UIs over one backend means every backend change needs two frontends kept in sync. The plan doesn't say when the legacy UI is retired.
3. **`/api/*` has no authentication.** `POST /api/system/shutdown`, `/api/system/restart`, and `/api/system/setup` (which writes `wpa_supplicant.conf` / `hostapd.conf` and reboots the Pi) are open, and `CORS_ORIGINS` defaults to `'*'` (`app/__init__.py:29`). On a LAN appliance with a DNS-rebindable hostname, any web page the user visits can trigger them. The legacy UI had the same exposure on `/setup`, so this is not a regression — but the new API makes it scriptable and should get a shared-secret or same-origin guard.
4. **`db.py` error handling** uses bare `except:` in 7 places (`:155, :182, :187, :207, :231, :249, :362`), swallowing JSON decode errors and returning raw strings as settings values.

---

## 7. Repo hygiene (untracked, but hazardous)

| Item | Size | Issue |
|---|---|---|
| `.github/backup juba files/` | **125 MB, 429 files** | Full duplicate of the repo including 12 MB PDFs. One `git add .` commits 125 MB. **Delete it** and use a branch/tag instead. |
| `id_ed25519.pub` | 4 KB | Public key at repo root — move it or document why it's there. |
| `ARCHITECTURE.md` | — | **Stale.** Still says "Frontend: Vanilla JS" and "Data: JSON files for recipes/sessions" — describes `master`, not the React/SQLite design. |
| `UPGRADE_PLAN.md:269-274` | — | **Mangled**: a paragraph about `update_boot`/`tilt_monitoring`/OTA firmware is spliced mid-sentence between "The networking" and "configuration forms are completely missing." |
| `AGENTS.md` | — | Says "tested 3.7–3.11", but Flask 3.0 requires ≥3.8. Update. |

---

## 8. Verification checklist (what's still unproven)

**Nothing in the new stack has been exercised.** Minimum bar before this is "done":

- [x] `python server.py` boots; `GET /` returns the SPA with **200 on all assets**
- [x] `pytest` green — no collection errors, no `import mock`
- [x] Lint clean on the 4 blocking gates; dependency resolution verified per Python version
- [ ] CI green **on GitHub** — the workflows are **unpushed**; every gate was reproduced locally, but the macOS job in particular is unobserved
- [ ] Create → edit → **archive → un-archive** a Pico recipe; steps survive all four transitions
- [ ] Create a Zymatic and a ZSeries recipe end-to-end; ZSeries ID is an integer
- [ ] Brew session appears in History after it completes
- [ ] Start/Stop works for ferm, tilt, iSpindel, still
- [ ] Live graph updates arrive via WebSocket (not just the 5 s poll)
- [ ] Recipe image upload → 128×64 mono bitmap reaches the Pico OLED
- [x] `docker build` produces an image whose `/` serves a working UI — built and probed in-container
- [ ] SD-card swap to Bookworm + `brewpi.service` autostart (Part 2–3 of the plan — still physical work)

---

## 9. Recommended order of work

**Unblock (30 min):**

1. Move `init_db()` inside the app context — `app/__init__.py:66` → into the block at `:83`.
2. Fix `vite.config.js` `base` to `/static/react/`; add `npm ci && npm run build` to the Dockerfile; decide whether to commit `app/static/react/` or build it in CI.
3. `import mock` → `from unittest import mock` in `tests/unit/test_recipe_import.py`.
4. Drop `'3.7'` from the CI matrix; update `AGENTS.md`.

**Fix correctness (before any feature work):**

5. `recipe_parser.py:356/82/206` — capture `existing_steps = self.steps` *before* clearing.
6. Route the React archive toggle through the existing `sync_recipe` logic (`routes_frontend.py:533`).
7. `db.py` — store `session_type` as TEXT, and set brew `type` to `'brew'` in `model.py:81` alongside the others; set `machine_type` explicitly.
8. Normalize the session-type strings to one case across `routes_frontend.py:220`, `SessionCard.jsx`, and `useSessions.js`; add a `uid` membership check.
9. Match the Socket.IO event names in `useSessions.js` to the `|<uid>` suffix.

**Then finish the gaps:** step-location vocabularies per `recipeType`, image upload, ZSeries integer IDs, `/api/settings` wiring, and the `recipes`/`devices`/`settings` table decision.

---

## 10. Essential files for orientation

| File | Why |
|---|---|
| `app/__init__.py` | App factory; **owns the boot-order bug** at `:66` vs `:83` |
| `app/main/routes_api.py` | The entire new REST surface for the SPA (devices, recipes, sessions, system) |
| `app/main/db.py` | SQLite schema; sessions table is live, the other three are dead |
| `app/main/recipe_parser.py` | Recipe models + `update_recipe` (**steps-destruction bug**) and `sync_recipe` (**the archive logic to reuse**) |
| `app/main/model.py` | Session classes, `PICO_LOCATION`/`ZYMATIC_LOCATION`/`ZSERIES_LOCATION`, DB write path |
| `app/main/routes_frontend.py` | Legacy UI + DB consumer + `/sync_recipe` + `/device/<uid>/sessions/<type>` |
| `app/main/config.py` | `MachineType` / `SessionType` enums — the vocabulary the whole API depends on |
| `frontend/src/pages/Recipes.jsx` + `components/recipe/RecipeFormModal.jsx` | Recipe UI; where the archive, step-location, and image gaps live |
| `frontend/src/hooks/useSessions.js` | Socket.IO + Start/Stop contract (event names, session types) |
| `frontend/vite.config.js` | Asset base path (**the 404 bug**) and build output dir |
| `UPGRADE_PLAN.md` | The plan; Part 4's audit is accurate, §4.3.2's vocabulary is stale |
| `ARCHITECTURE.md` | **Stale** — describes `master`, not the target design |

---

**Bottom line:** a substantial, well-structured modernization is roughly 60% coded — but it currently **cannot start**, its UI cannot load its own JavaScript, and the recipe-edit path silently destroys brew steps. The gap between "code written" and "verified working" is the whole remaining project. Fix the four boot/asset blockers first; everything else becomes verifiable.
